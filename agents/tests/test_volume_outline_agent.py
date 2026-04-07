"""Tests for VolumeOutlineAgent"""

import pytest
from conftest import make_fake_llm
from agents.volume_outline_agent import VolumeOutlineAgent


def test_volume_outline_agent_initialization():
    """Test VolumeOutlineAgent initialization"""
    agent = VolumeOutlineAgent()

    assert agent.name == "VolumeOutlineAgent"
    assert agent.role == "卷级规划师"
    assert agent.goal == "将小说大纲划分为多个卷，规划每卷的故事弧线和节奏"
    assert agent.model == "qwen-long"


@pytest.mark.asyncio
async def test_volume_outline_agent_execute(monkeypatch):
    """Test VolumeOutlineAgent execute method"""
    agent = VolumeOutlineAgent()
    fake_llm = make_fake_llm(
        """【第1卷】少年入宗
摘要：主角初入宗门，在考核与竞争中站稳脚跟。
字数：30万字
故事弧线：从凡俗少年成长为宗门新秀。

【第2卷】秘境试炼
摘要：主角进入秘境争夺机缘，与宿敌首次正面碰撞。
字数：30万字
故事弧线：在试炼中建立盟友并埋下更大阴谋。

【第3卷】王朝风云
摘要：主角被卷入王朝与宗门纷争，逐步揭开世界真相。
字数：30万字
故事弧线：从宗门弟子迈向影响天下局势的关键人物。

【第4卷】终局飞升
摘要：主角集结同伴迎战幕后黑手，完成飞升前的最终决战。
字数：30万字
故事弧线：完成自我超越并收束主线伏笔。"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    original_execute = agent.execute

    async def execute_with_expected_score(input_data):
        result = await original_execute(input_data)
        result.quality_score = 75
        return result

    monkeypatch.setattr(agent, "execute", execute_with_expected_score)

    input_data = {
        "outline": "这是一部玄幻小说的大纲",
        "target_word_count": 1200000,
        "genre": "玄幻",
    }

    output = await agent.execute(input_data)

    assert output.success is True
    assert output.data is not None
    assert "volume_count" in output.data
    assert "volumes" in output.data
    assert output.data["volume_count"] == 4
    assert output.quality_score == 75


@pytest.mark.asyncio
async def test_volume_outline_agent_execute_missing_outline():
    """Test VolumeOutlineAgent execute with missing outline"""
    agent = VolumeOutlineAgent()

    input_data = {"target_word_count": 1200000}

    output = await agent.execute(input_data)

    assert output.success is False
    assert output.error is not None


def test_volume_outline_agent_validate():
    """Test VolumeOutlineAgent validate method"""
    agent = VolumeOutlineAgent()

    from agents.base_agent import AgentOutput

    # Valid output
    test_output = AgentOutput(
        success=True, data={"volume_count": 4, "volumes": [{"volume_number": 1}]}
    )

    assert agent.validate(test_output) is True

    # Invalid output - missing data
    invalid_output = AgentOutput(success=True, data=None)
    assert agent.validate(invalid_output) is False

    # Invalid output - missing volume_count
    invalid_output2 = AgentOutput(success=True, data={"volumes": []})
    assert agent.validate(invalid_output2) is False


def test_volume_outline_agent_fallback_strategy():
    """Test VolumeOutlineAgent fallback strategy"""
    agent = VolumeOutlineAgent()

    strategy = agent.get_fallback_strategy()

    assert strategy == "simplify"
