"""Agent implementations for novel creation"""

from .base_agent import BaseAgent, AgentOutput
from .outline_agent import OutlineAgent
from .character_agent import CharacterAgent

__all__ = ["BaseAgent", "AgentOutput", "OutlineAgent", "CharacterAgent"]