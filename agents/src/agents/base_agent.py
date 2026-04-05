"""Base Agent class for all novel creation agents"""

from abc import ABC, abstractmethod
from typing import Any, Dict, Optional
from pydantic import BaseModel
import os


class AgentOutput(BaseModel):
    """Standard output format for all agents"""
    success: bool
    data: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
    quality_score: Optional[int] = None  # 0-100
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
        max_iterations: int = 5
    ):
        self.name = name
        self.role = role
        self.goal = goal
        self.model = model
        self.max_iterations = max_iterations
        self.iteration_count = 0
        self.model_config = None  # Will be set via input_data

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
        if config.get('modelName'):
            self.model = config['modelName']

    def get_model_config(self) -> Dict[str, str]:
        """Get model configuration for API calls"""
        # Use dynamic config if available, otherwise fallback to env vars
        if self.model_config:
            return {
                "api_key": self.model_config.get('apiKey', ''),
                "base_url": self.model_config.get('apiEndpoint', ''),
                "model": self.model_config.get('modelName', self.model),
                "max_tokens": self.model_config.get('maxTokens', 32000)
            }

        # Fallback to environment variables
        api_key = os.getenv("ALIBABA_BAILIAN_API_KEY")
        base_url = os.getenv("ALIBABA_BAILIAN_OPENAI_ENDPOINT")

        return {
            "api_key": api_key,
            "base_url": base_url,
            "model": self.model
        }

    def __repr__(self) -> str:
        return f"{self.__class__.__name__}(name='{self.name}', model='{self.model}')"