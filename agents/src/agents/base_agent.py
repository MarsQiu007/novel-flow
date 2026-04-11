"""Base Agent class for all novel creation agents"""

from abc import ABC, abstractmethod
from copy import deepcopy
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional
from pydantic import BaseModel
from langchain_openai import ChatOpenAI
import os

from memory import (
    append_improvement_note,
    append_memory_event,
    normalize_memory_snapshot,
    summarize_memory,
)


DEFAULT_AGENT_LLM_TIMEOUT_SECONDS = 20 * 60


def sanitize_proxy_environment() -> None:
    """清理会导致 httpx / ChatOpenAI 校验失败的代理变量。"""
    proxy_keys = (
        "OPENAI_PROXY",
        "openai_proxy",
        "HTTP_PROXY",
        "http_proxy",
        "HTTPS_PROXY",
        "https_proxy",
        "ALL_PROXY",
        "all_proxy",
    )

    for key in proxy_keys:
        value = os.environ.get(key)
        if not value:
            continue

        if value.strip().startswith("socks://"):
            os.environ.pop(key, None)


class AgentOutput(BaseModel):
    """Standard output format for all agents"""

    success: bool
    data: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
    quality_score: Optional[int] = None  # 0-100
    token_usage: Optional[int] = None
    metadata: Optional[Dict[str, Any]] = None


class BaseAgent(ABC):
    """
    Base class for all novel creation agents.

    All agents must implement:
    - execute(): Main execution logic
    - validate(): Output validation
    - get_fallback_strategy(): Fallback behavior on failure
    """

    def __init__(
        self,
        name: str,
        role: str,
        goal: str,
        model: str = "qwen-max",
        max_iterations: int = 5,
    ):
        self.name = name
        self.role = role
        self.goal = goal
        self.model = model
        self.max_iterations = max_iterations
        self.iteration_count = 0
        self.model_config = None  # Will be set via input_data
        self.stream_callback: Optional[Callable[[str], None]] = None
        self.agent_profile: Dict[str, Any] = self.build_default_agent_profile()
        self.style_profile: Dict[str, Any] = {}
        self.verification_profile: Dict[str, Any] = {}
        self.allowed_skills: List[str] = []
        self.memory_snapshot: Dict[str, Any] = normalize_memory_snapshot(
            self.name, None
        )

    @abstractmethod
    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Main execution method for the agent.

        Args:
            input_data: Input data for the agent

        Returns:
            AgentOutput with success status and data
        """
        pass

    @abstractmethod
    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the agent output.

        Args:
            output: The output to validate

        Returns:
            True if valid, False otherwise
        """
        pass

    @abstractmethod
    def get_fallback_strategy(self) -> str:
        """
        Get the fallback strategy when agent fails.

        Returns:
            Strategy name (e.g., "retry", "simplify", "abort")
        """
        pass

    def should_retry(self) -> bool:
        """Check if agent should retry based on iteration count"""
        return self.iteration_count < self.max_iterations

    def increment_iteration(self):
        """Increment iteration counter"""
        self.iteration_count += 1

    def reset_iterations(self):
        """Reset iteration counter"""
        self.iteration_count = 0

    def set_model_config(self, config: Dict[str, Any]):
        """Set model configuration dynamically from backend"""
        self.model_config = config
        if config.get("modelName"):
            self.model = config["modelName"]

    def set_runtime_context(
        self,
        agent_profile: Optional[Dict[str, Any]] = None,
        memory_snapshot: Optional[Dict[str, Any]] = None,
        style_profile: Optional[Dict[str, Any]] = None,
        verification_profile: Optional[Dict[str, Any]] = None,
        allowed_skills: Optional[List[str]] = None,
    ):
        """注入运行期配置，让 agent 可以访问能力、记忆和风格信息。"""
        if agent_profile:
            self.agent_profile = self.merge_agent_profile(agent_profile)

        if memory_snapshot is not None:
            self.load_memory(memory_snapshot)

        self.style_profile = (
            deepcopy(style_profile) if isinstance(style_profile, dict) else {}
        )
        self.verification_profile = (
            deepcopy(verification_profile)
            if isinstance(verification_profile, dict)
            else {}
        )

        if isinstance(allowed_skills, list):
            self.allowed_skills = [str(skill) for skill in allowed_skills if skill]
        else:
            self.allowed_skills = []

    def get_model_config(self) -> Dict[str, Any]:
        """Get model configuration for API calls"""
        # Use dynamic config if available, otherwise fallback to env vars
        if self.model_config:
            return {
                "api_key": self.model_config.get("apiKey", ""),
                "base_url": self.model_config.get("apiEndpoint", ""),
                "model": self.model_config.get("modelName", self.model),
                "max_tokens": self.model_config.get("maxTokens", 32000),
            }

        # Fallback to environment variables
        api_key = os.getenv("ALIBABA_BAILIAN_API_KEY")
        base_url = os.getenv("ALIBABA_BAILIAN_OPENAI_ENDPOINT")

        return {"api_key": api_key, "base_url": base_url, "model": self.model}

    def build_default_agent_profile(self) -> Dict[str, Any]:
        """默认能力画像，供后续执行链与前端展示。"""
        return {
            "name": self.name,
            "role": self.role,
            "goal": self.goal,
            "enabled": True,
            "maxIterations": self.max_iterations,
            "preferredModel": self.model,
            "skills": [],
            "memoryProfile": {
                "type": "layered",
                "maxWorkingItems": 12,
                "maxEpisodes": 40,
            },
            "styleProfile": {},
            "verificationProfile": {},
            "improvementProfile": {
                "enabled": True,
                "strategy": "reflection-lite",
            },
        }

    def merge_agent_profile(self, profile: Dict[str, Any]) -> Dict[str, Any]:
        """将外部 profile 合并到默认 profile。"""
        merged = deepcopy(self.build_default_agent_profile())
        for key, value in profile.items():
            if isinstance(value, dict) and isinstance(merged.get(key), dict):
                merged[key] = {**merged[key], **deepcopy(value)}
            else:
                merged[key] = deepcopy(value)
        return merged

    def get_agent_profile(self) -> Dict[str, Any]:
        """返回当前 agent profile。"""
        return deepcopy(self.agent_profile)

    def load_memory(self, snapshot: Optional[Dict[str, Any]]):
        """加载记忆快照。"""
        self.memory_snapshot = normalize_memory_snapshot(self.name, snapshot)

    def snapshot_memory(self) -> Dict[str, Any]:
        """导出记忆快照。"""
        snapshot = deepcopy(self.memory_snapshot)
        snapshot["last_updated"] = self.current_timestamp()
        return snapshot

    def get_memory_summary(self) -> Dict[str, Any]:
        """导出轻量记忆摘要。"""
        return summarize_memory(self.memory_snapshot)

    def remember(self, event_type: str, payload: Dict[str, Any]):
        """记录一次运行事件到 episodic memory。"""
        append_memory_event(
            self.memory_snapshot,
            {
                "type": event_type,
                "payload": deepcopy(payload),
                "timestamp": self.current_timestamp(),
            },
        )
        self.memory_snapshot["last_updated"] = self.current_timestamp()

    def set_working_memory(self, key: str, value: Any):
        """更新 working memory。"""
        working_memory = self.memory_snapshot.setdefault("working_memory", {})
        if isinstance(working_memory, dict):
            working_memory[key] = deepcopy(value)
        self.memory_snapshot["last_updated"] = self.current_timestamp()

    def note_improvement(self, title: str, detail: str, score: Optional[float] = None):
        """记录轻量自我改进笔记。"""
        improvement_note: Dict[str, Any] = {
            "title": title,
            "detail": detail,
            "timestamp": self.current_timestamp(),
        }
        if score is not None:
            improvement_note["score"] = score

        append_improvement_note(self.memory_snapshot, improvement_note)
        self.memory_snapshot["last_updated"] = self.current_timestamp()

    def get_enabled_skills(self) -> List[str]:
        """返回可用技能列表。"""
        profile_skills = self.agent_profile.get("skills")
        if isinstance(profile_skills, list) and profile_skills:
            return [str(skill) for skill in profile_skills if skill]
        return list(self.allowed_skills)

    def call_skill(
        self, skill_name: str, payload: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """当前阶段的轻量技能调用占位，记录调用意图供后续工具链接入。"""
        enabled_skills = self.get_enabled_skills()
        if skill_name not in enabled_skills:
            raise ValueError(f"Skill not enabled for {self.name}: {skill_name}")

        result = {
            "skill": skill_name,
            "status": "registered",
            "payload": deepcopy(payload) if isinstance(payload, dict) else {},
        }
        self.remember("skill_call", result)
        return result

    def build_execution_metadata(
        self,
        extra_metadata: Optional[Dict[str, Any]] = None,
        quality_breakdown: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """统一构建执行元数据，避免每个 agent 重复拼装。"""
        metadata: Dict[str, Any] = {
            "agentProfile": self.get_agent_profile(),
            "enabledSkills": self.get_enabled_skills(),
            "memory": self.get_memory_summary(),
            "memorySnapshot": self.snapshot_memory(),
            "styleProfile": deepcopy(self.style_profile),
            "verificationProfile": deepcopy(self.verification_profile),
            "iterationCount": self.iteration_count,
        }

        if quality_breakdown:
            metadata["qualityBreakdown"] = deepcopy(quality_breakdown)

        if extra_metadata:
            metadata.update(deepcopy(extra_metadata))

        return metadata

    def current_timestamp(self) -> str:
        """返回统一时间戳。"""
        return datetime.now(timezone.utc).isoformat()

    def set_stream_callback(self, callback: Optional[Callable[[str], None]]):
        """Set callback for streaming incremental output."""
        self.stream_callback = callback

    def emit_stream_chunk(self, chunk: str):
        """Emit text chunk to stream callback when enabled."""
        if self.stream_callback and chunk:
            self.stream_callback(chunk)

    def require_model_config(self) -> Dict[str, Any]:
        """Validate required model configuration before making API calls"""
        config = self.get_model_config()

        if not config.get("api_key"):
            raise ValueError(
                "API key not configured. Please configure the model in Settings UI before starting workflow."
            )

        if not config.get("base_url"):
            raise ValueError(
                "API endpoint not configured. Please configure the model in Settings UI before starting workflow."
            )

        if not config.get("model"):
            raise ValueError(
                "Model name not configured. Please configure the model in Settings UI before starting workflow."
            )

        return config

    def create_llm(
        self,
        temperature: float,
        max_tokens: Optional[int] = None,
        request_timeout: Optional[int] = None,
    ) -> ChatOpenAI:
        """Create a unified ChatOpenAI client with safer defaults"""
        sanitize_proxy_environment()
        config = self.require_model_config()
        model_max_tokens = config.get("max_tokens") or 32000
        default_output_tokens = int(os.getenv("AGENT_MAX_OUTPUT_TOKENS", "8192"))
        llm_max_tokens = max_tokens or min(model_max_tokens, default_output_tokens)
        llm_timeout = request_timeout or int(
            os.getenv(
                "AGENT_LLM_TIMEOUT_SECONDS", str(DEFAULT_AGENT_LLM_TIMEOUT_SECONDS)
            )
        )

        extra_body = dict(config.get("extra_body") or {})
        base_url = str(config.get("base_url") or "")
        is_dashscope = any(
            marker in base_url for marker in ("dashscope", "aliyuncs.com", "bailian")
        )
        if is_dashscope:
            extra_body.setdefault("enable_thinking", False)

        llm_kwargs: Dict[str, Any] = {
            "model": config.get("model", self.model),
            "openai_api_key": config["api_key"],
            "openai_api_base": base_url,
            "temperature": temperature,
            "max_tokens": llm_max_tokens,
            "request_timeout": llm_timeout,
        }

        if extra_body:
            llm_kwargs["extra_body"] = extra_body

        return ChatOpenAI(**llm_kwargs)

    def extract_text_content(self, response: Any) -> str:
        """Normalize LangChain response content into plain text"""
        content = getattr(response, "content", "")

        if isinstance(content, str):
            return content

        if isinstance(content, list):
            normalized_parts = []
            for item in content:
                if isinstance(item, str):
                    normalized_parts.append(item)
                elif isinstance(item, dict):
                    normalized_parts.append(str(item.get("text", item)))
                else:
                    normalized_parts.append(str(item))
            return "\n".join(part for part in normalized_parts if part)

        return str(content)

    def extract_token_usage(self, response: Any) -> int:
        """Extract total token usage from LangChain response metadata"""
        response_metadata = getattr(response, "response_metadata", None) or {}
        token_usage = response_metadata.get("token_usage", {})
        return int(token_usage.get("total_tokens", 0) or 0)

    def __repr__(self) -> str:
        return f"{self.__class__.__name__}(name='{self.name}', model='{self.model}')"
