"""Agent implementations for novel creation"""

from .base_agent import BaseAgent, AgentOutput
from .outline_agent import OutlineAgent
from .character_agent import CharacterAgent
from .content_generation_agent import ContentGenerationAgent
from .quality_supervisor_agent import QualitySupervisorAgent
from .volume_outline_agent import VolumeOutlineAgent
from .chapter_outline_agent import ChapterOutlineAgent
from .chapter_state_extractor import ChapterStateExtractor
from .plot_optimization_agent import PlotOptimizationAgent
from .style_consistency_agent import StyleConsistencyAgent
from .character_consistency_agent import CharacterConsistencyAgent
from .reader_agent import ReaderAgent

__all__ = [
    "BaseAgent",
    "AgentOutput",
    "OutlineAgent",
    "CharacterAgent",
    "ContentGenerationAgent",
    "QualitySupervisorAgent",
    "VolumeOutlineAgent",
    "ChapterOutlineAgent",
    "ChapterStateExtractor",
    "PlotOptimizationAgent",
    "StyleConsistencyAgent",
    "CharacterConsistencyAgent",
    "ReaderAgent",
]
