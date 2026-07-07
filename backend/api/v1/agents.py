"""에이전트 엔드포인트 — CRUD + 활동 이력 + Brain OS 파견 + SSE 채팅 + OAuth 연결."""

import json
import os
import uuid
from collections.abc import AsyncGenerator

from fastapi import APIRouter, Depends, File, HTTPException, Request, Response, UploadFile, status
from fastapi.responses import FileResponse, RedirectResponse, StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

import httpx

from agents.brainos import dispatch_client
from agents.brainos.report_agent import ReportAgent
from agents.brainos.tax_agent import TaxAgent
from agents.claude.payroll_agent import build_payroll_agent
from api.deps import get_current_user, get_db, require_roles
from authlib.integrations.starlette_client import OAuth
from config import settings
from core.security import decrypt_api_key, encrypt_api_key
from models import Agent, AuditLog, DispatchTask, User
from schemas.agent import (
    AgentActivityItem,
    AgentCreate,
    AgentRead,
    BrainosImportRequest,
    BrainosListRequest,
    DispatchChatRequest,
    DispatchRequest,
    DispatchTaskRead,
)
from schemas.agent_chat import ChatRequest

router = APIRouter()

# Google OAuth 클라이언트 (Vertex AI 스코프 포함)
_oauth = OAuth()
_oauth.register(
    name="google_vertex",
    client_id=settings.GOOGLE_CLIENT_ID,
    client_secret=settings.GOOGLE_CLIENT_SECRET,
    server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
    client_kwargs={
        "scope": "openid email profile https://www.googleapis.com/auth/cloud-platform"
    },
)


def _sse(event: dict) -> str:
    return f"data: {json.dumps(event, ensure_ascii=False, default=str)}\n\n"


# ---------- 채팅 첨부 업로드/서빙 ----------

_CHAT_UPLOAD_DIR = os.path.join("uploads", "chat")


@router.post("/chat/upload")
async def chat_upload(
    request: Request,
    file: UploadFile = File(...),
    _user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> dict:
    """채팅 첨부 파일/이미지 업로드. 에이전트가 가져갈 수 있는 URL 반환."""
    os.makedirs(_CHAT_UPLOAD_DIR, exist_ok=True)
    ext = os.path.splitext(file.filename or "")[1][:10]
    stored = f"{uuid.uuid4().hex}{ext}"
    path = os.path.join(_CHAT_UPLOAD_DIR, stored)
    data = await file.read()
    if len(data) > 20 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="20MB 이하 파일만 첨부할 수 있습니다.")
    with open(path, "wb") as f:
        f.write(data)

    rel = f"/api/v1/agents/chat/files/{stored}"
    base = str(request.base_url).rstrip("/")  # 에이전트(Brain OS)가 가져갈 절대 URL
    return {
        "filename": file.filename,
        "content_type": file.content_type,
        "preview_url": rel,           # 브라우저 미리보기(프록시 경유)
        "agent_url": f"{base}{rel}",  # 에이전트가 fetch 할 절대 URL
    }


@router.get("/chat/files/{name}")
async def chat_file(name: str) -> FileResponse:
    """업로드된 첨부 파일 서빙(인증 없음 — 에이전트가 직접 fetch)."""
    safe = os.path.basename(name)  # 경로 탈출 방지
    path = os.path.join(_CHAT_UPLOAD_DIR, safe)
    if not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="파일을 찾을 수 없습니다.")
    return FileResponse(path)


async def _get_agent_or_404(db: AsyncSession, agent_id: int) -> Agent:
    agent = await db.get(Agent, agent_id)
    if agent is None:
        raise HTTPException(status_code=404, detail="에이전트를 찾을 수 없습니다.")
    return agent


def _brainos_conn(agent: Agent) -> tuple[str, str, str]:
    """Brain OS 에이전트 행에서 (base_url, token, 원격 agent_id) 복원."""
    if agent.agent_type != "BRAIN_OS":
        raise HTTPException(status_code=400, detail="Brain OS 에이전트만 파견할 수 있습니다.")
    if not agent.api_endpoint or not agent.api_key_enc or not agent.model_name:
        raise HTTPException(status_code=400, detail="Brain OS 연결 정보(주소/토큰/agent_id)가 불완전합니다.")
    try:
        token = decrypt_api_key(agent.api_key_enc)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail="토큰 복호화 실패") from exc
    return agent.api_endpoint, token, agent.model_name


# ---------- Google OAuth 자동 연결 (/oauth 먼저 등록 — /{id} 충돌 방지) ----------

@router.get("/oauth/start")
async def oauth_start(
    request: Request,
    provider: str = "google",
    agent_name: str = "Google AI 연결",
    model_name: str | None = None,
    _user: User = Depends(require_roles("ADMIN")),
):
    """AI 공급업체 OAuth 연결 시작 (현재 Google Vertex AI 지원)."""
    if provider != "google":
        raise HTTPException(status_code=400, detail=f"자동 OAuth 연결 미지원 공급업체: {provider}")
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=501, detail="Google OAuth 미설정 (GOOGLE_CLIENT_ID 필요)")

    redirect_uri = f"{settings.OAUTH_REDIRECT_BASE}/api/v1/agents/oauth/callback/google"
    # state에 agent 메타 정보를 담아 콜백에서 사용
    request.session["oauth_agent_meta"] = {
        "name": agent_name,
        "model_name": model_name,
        "provider": "google",
    }
    return await _oauth.google_vertex.authorize_redirect(request, redirect_uri)


@router.get("/oauth/callback/google")
async def oauth_callback_google(
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("ADMIN")),
):
    """Google OAuth 콜백 — 토큰을 암호화하여 Agent 레코드로 저장."""
    try:
        token = await _oauth.google_vertex.authorize_access_token(request)
    except Exception:
        raise HTTPException(status_code=400, detail="Google OAuth 인증 실패")

    meta = request.session.pop("oauth_agent_meta", {})
    access_token = token.get("access_token", "")

    api_key_enc: str | None = None
    if access_token:
        try:
            api_key_enc = encrypt_api_key(access_token)
        except RuntimeError:
            pass

    agent = Agent(
        name=meta.get("name", "Google AI 연결"),
        provider="google",
        agent_type="CUSTOM",
        auth_type="OAUTH",
        api_endpoint="https://generativelanguage.googleapis.com",
        api_key_enc=api_key_enc,
        model_name=meta.get("model_name"),
        is_active=True,
    )
    db.add(agent)
    await db.flush()
    db.add(AuditLog(
        agent_id=agent.id,
        user_id=current_user.id,
        action="CREATE",
        table_name="agents",
        record_id=agent.id,
        new_value={"name": agent.name, "provider": "google", "auth_type": "OAUTH"},
    ))
    await db.commit()
    return RedirectResponse(url=f"{settings.FRONTEND_URL}/agents?connected=true")


# ---------- CRUD ----------

@router.get("", response_model=list[AgentRead])
async def list_agents(
    is_active: bool | None = None,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> list[Agent]:
    """등록된 AI 연결 목록."""
    stmt = select(Agent).order_by(Agent.id)
    if is_active is not None:
        stmt = stmt.where(Agent.is_active == is_active)
    return list((await db.execute(stmt)).scalars().all())


@router.post("", response_model=AgentRead, status_code=status.HTTP_201_CREATED)
async def create_agent(
    body: AgentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Agent:
    """AI 연결 등록 (API 키/OAuth 토큰은 암호화 저장)."""
    api_key_enc: str | None = None
    if body.api_key:
        try:
            api_key_enc = encrypt_api_key(body.api_key)
        except RuntimeError as exc:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=str(exc),
            ) from exc

    agent = Agent(
        name=body.name,
        provider=body.provider,
        agent_type=body.agent_type,
        auth_type=body.auth_type,
        api_endpoint=body.api_endpoint,
        api_key_enc=api_key_enc,
        model_name=body.model_name,
        capabilities=body.capabilities,
        config=body.config,
        is_active=body.is_active,
    )
    db.add(agent)
    await db.flush()

    db.add(
        AuditLog(
            agent_id=agent.id,
            user_id=current_user.id,
            action="CREATE",
            table_name="agents",
            record_id=agent.id,
            new_value={"name": agent.name, "provider": agent.provider, "auth_type": agent.auth_type},
        )
    )
    await db.commit()
    await db.refresh(agent)
    return agent


@router.delete("/{agent_id}", status_code=status.HTTP_204_NO_CONTENT)
async def deactivate_agent(
    agent_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> Response:
    """AI 연결 해제 (soft delete: is_active=False)."""
    agent = await _get_agent_or_404(db, agent_id)
    agent.is_active = False
    db.add(
        AuditLog(
            agent_id=agent.id,
            user_id=current_user.id,
            action="DELETE",
            table_name="agents",
            record_id=agent.id,
            new_value={"name": agent.name},
        )
    )
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------- 활동 이력 ----------

@router.get("/{agent_id}/activity", response_model=list[AgentActivityItem])
async def get_agent_activity(
    agent_id: int,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> list[AuditLog]:
    """AI 연결 활동 이력 (AuditLog 기반)."""
    await _get_agent_or_404(db, agent_id)
    stmt = (
        select(AuditLog)
        .where(AuditLog.agent_id == agent_id)
        .order_by(AuditLog.created_at.desc())
        .limit(50)
    )
    return list((await db.execute(stmt)).scalars().all())


# ---------- Brain OS 에이전트 연동 (목록/등록/파견 채팅/이력) ----------

@router.post("/brainos/list")
async def brainos_list_agents(
    body: BrainosListRequest,
    _user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> list[dict]:
    """Brain OS 에서 파견 가능한 에이전트 목록 미리보기 (등록 전)."""
    try:
        return await dispatch_client.list_dispatch_agents(body.base_url, body.token)
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Brain OS 응답 오류 {exc.response.status_code}: {exc.response.text[:200]}",
        ) from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Brain OS 연결 실패: {exc}") from exc


@router.post("/brainos/import", response_model=list[AgentRead], status_code=status.HTTP_201_CREATED)
async def brainos_import_agents(
    body: BrainosImportRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> list[Agent]:
    """선택한 Brain OS 파견 에이전트를 로컬에 등록(연동)한다."""
    try:
        token_enc = encrypt_api_key(body.token)
    except Exception as exc:  # noqa: BLE001 - 암호화 설정 오류를 명확히 전달
        raise HTTPException(
            status_code=500, detail=f"토큰 암호화 실패(ENCRYPTION_KEY 확인): {exc}"
        ) from exc

    created: list[Agent] = []
    for item in body.agents:
        agent = Agent(
            name=item.name,
            provider="brainos",
            agent_type="BRAIN_OS",
            auth_type="API_KEY",
            api_endpoint=body.base_url,
            api_key_enc=token_enc,
            model_name=item.agent_id,
            capabilities={"role": item.role} if item.role else None,
            config={"source": "brainos_dispatch", "remote": item.meta or {}},
            is_active=True,
        )
        db.add(agent)
        await db.flush()
        db.add(
            AuditLog(
                agent_id=agent.id,
                user_id=current_user.id,
                action="CREATE",
                table_name="agents",
                record_id=agent.id,
                new_value={"name": agent.name, "provider": "brainos", "remote_agent_id": item.agent_id},
            )
        )
        created.append(agent)

    await db.commit()
    for a in created:
        await db.refresh(a)
    return created


@router.post("/{agent_id}/dispatch-chat")
async def dispatch_chat_to_agent(
    agent_id: int,
    body: DispatchChatRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> dict:
    """등록된 Brain OS 에이전트에 메시지를 파견하고 이력을 기록한다."""
    agent = await _get_agent_or_404(db, agent_id)
    base_url, token, remote_agent_id = _brainos_conn(agent)

    task = DispatchTask(
        agent_id=agent.id,
        company_id=body.company_id,
        session_id=body.session_id,
        message=body.message,
        request={"agent_id": remote_agent_id, "session_id": body.session_id},
        status="DISPATCHED",
    )
    try:
        resp = await dispatch_client.dispatch_chat(
            base_url, token, remote_agent_id, body.message, session_id=body.session_id
        )
        task.response = resp
        task.session_id = dispatch_client.extract_session_id(resp) or body.session_id
        task.brainos_task_id = dispatch_client.extract_task_id(resp)
        task.status = "COMPLETED"
    except httpx.HTTPError as exc:
        task.response = {"error": f"{exc.__class__.__name__}: {exc}"}
        task.status = "ERROR"

    db.add(task)
    db.add(
        AuditLog(
            agent_id=agent.id,
            user_id=current_user.id,
            action="AGENT_DISPATCH",
            table_name="agents",
            record_id=agent.id,
            new_value={"message_preview": body.message[:100], "status": task.status},
        )
    )
    await db.commit()
    await db.refresh(task)
    return {
        "task": DispatchTaskRead.model_validate(task).model_dump(),
        "response": task.response,
    }


@router.get("/dispatch-tasks", response_model=list[DispatchTaskRead])
async def list_dispatch_tasks(
    agent_id: int | None = None,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> list[DispatchTask]:
    """Brain OS 파견 이력 (최근 100건)."""
    stmt = select(DispatchTask).order_by(DispatchTask.id.desc()).limit(100)
    if agent_id is not None:
        stmt = stmt.where(DispatchTask.agent_id == agent_id)
    return list((await db.execute(stmt)).scalars().all())


@router.post("/dispatch-tasks/{task_id}/refresh", response_model=DispatchTaskRead)
async def refresh_dispatch_task(
    task_id: int,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> DispatchTask:
    """원격 Brain OS 태스크 상태를 best-effort 로 갱신한다."""
    task = await db.get(DispatchTask, task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="파견 이력을 찾을 수 없습니다.")
    if task.brainos_task_id:
        agent = await db.get(Agent, task.agent_id)
        if agent is not None:
            base_url, token, _ = _brainos_conn(agent)
            remote = await dispatch_client.get_task(base_url, token, task.brainos_task_id)
            if remote:
                task.response = {**(task.response or {}), "remote_task": remote}
                new_status = remote.get("status")
                if isinstance(new_status, str) and new_status:
                    task.status = new_status.upper()
                await db.commit()
                await db.refresh(task)
    return task


# ---------- Brain OS 파견 (레거시 task 디스패치) ----------

@router.post("/dispatch")
async def dispatch_task(
    body: DispatchRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> dict:
    """Brain OS 에 업무 파견."""
    agent = await _get_agent_or_404(db, body.agent_id)
    if agent.agent_type != "BRAIN_OS":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Brain OS 에이전트만 파견할 수 있습니다.",
        )

    payload = body.payload or {}
    if body.task_type == "FINANCIAL_REPORT":
        worker = ReportAgent()
        result = await worker.dispatch_report(
            company_data=payload.get("company", {}),
            report_params=payload.get("report_params", {}),
        )
    elif body.task_type == "TAX_FILING":
        worker = TaxAgent()
        result = await worker.dispatch_filing(
            schedule=payload.get("schedule", {}),
            company_data=payload.get("company", {}),
        )
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"지원하지 않는 task_type: {body.task_type}",
        )

    db.add(
        AuditLog(
            agent_id=agent.id,
            user_id=current_user.id,
            action="AGENT_DISPATCH",
            table_name="agents",
            record_id=agent.id,
            new_value={"task_type": body.task_type, "result": result},
        )
    )
    await db.commit()
    return result


# ---------- SSE 채팅 ----------

@router.post("/chat")
async def agent_chat(
    payload: ChatRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
) -> StreamingResponse:
    """Claude 급여 에이전트와 SSE 스트리밍 채팅."""

    async def event_stream() -> AsyncGenerator[str, None]:
        agent = build_payroll_agent(db)
        try:
            async for event in agent.run(payload.message, payload.context):
                yield _sse(event)
        except Exception as exc:  # noqa: BLE001
            yield _sse({"type": "error", "error": f"{exc.__class__.__name__}: {exc}"})

        try:
            db.add(
                AuditLog(
                    agent_id=payload.agent_id,
                    user_id=current_user.id,
                    action="AGENT_CHAT",
                    table_name="agents",
                    new_value={
                        "company_id": payload.company_id,
                        "message_preview": payload.message[:100],
                    },
                )
            )
            await db.commit()
        except Exception:  # noqa: BLE001
            pass

    return StreamingResponse(event_stream(), media_type="text/event-stream")
