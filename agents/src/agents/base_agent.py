"""Base Agent class for all novel creation agents"""

from abc import ABC, abstractmethod
from typing import Any, Callable, Dict, Optional
from pydantic import BaseModel
from langchain_openai import ChatOpenAI
import os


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
            os.getenv("AGENT_LLM_TIMEOUT_SECONDS", "100")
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
