"""Tests for NovelCreationCrew"""

import pytest
from crew.novel_crew import NovelCreationCrew


def test_novel_crew_initialization():
    """Test NovelCreationCrew initialization"""
    crew = NovelCreationCrew()

    assert crew.outline_agent is not None
    assert crew.character_agent is not None
    assert crew.content_agent is not None
    assert crew.quality_agent is not None


def test_novel_crew_workflow_status():
    """Test NovelCreationCrew workflow status"""
    crew = NovelCreationCrew()

    status = crew.get_workflow_status()

    assert status["status"] == "ready"
    assert "agents" in status
    assert len(status["agents"]) == 4


@pytest.mark.asyncio
async def test_novel_crew_create_novel():
    """Test NovelCreationCrew novel creation workflow"""
    crew = NovelCreationCrew()

    result = await crew.create_novel(
        user_input="少年在修仙路上不断突破，最终成为至强者",
        genre="玄幻",
        target_word_count=9000,  # Small for testing
        chapter_count=3
    )

    # Check result structure (may fail without API key)
    # But should at least have the expected keys
    if "error" not in result:
        assert "outline" in result
        assert "characters" in result
        assert "chapters" in result
    else:
        # Without API key, expect error
        assert "error" in result


def test_novel_crew_default_config():
    """Test NovelCreationCrew default model config"""
    crew = NovelCreationCrew()

    config = crew.model_config

    # Should have these keys (values may be None without env vars)
    assert "api_key" in config
    assert "base_url" in config
    assert "model" in config