import pytest

from conftest import make_fake_llm
from agents.chapter_state_extractor import ChapterStateExtractor


def test_chapter_state_extractor_initialization():
    agent = ChapterStateExtractor()

    assert agent.name == "ChapterStateExtractor"
    assert agent.role == "章后状态提炼器"
    assert agent.goal == "将已完成章节提炼为下一章可继承的结构化状态"


@pytest.mark.asyncio
async def test_chapter_state_extractor_execute(monkeypatch):
    agent = ChapterStateExtractor()
    fake_llm = make_fake_llm(
        """摘要：林烬接受了钟楼与怀表之间存在异常联系这一事实，并被迫留在钟楼继续追查。\n关键事件：林烬修好怀表；失窃案异象出现；座钟自动现身；林烬发现自己无法离开钟楼"""
    )
    monkeypatch.setattr(agent, "create_llm", lambda **kwargs: fake_llm)

    output = await agent.execute(
        {
            "chapter_text": "林烬修好怀表后，次日发现镇上异象重现，回到钟楼后又被困住。",
            "chapter_number": 2,
        }
    )

    assert output.success is True
    assert output.data is not None
    assert output.data["chapter_state"]["summary"].startswith("林烬接受了钟楼")
    assert len(output.data["chapter_state"]["key_events"]) >= 3


def test_chapter_state_extractor_validate():
    agent = ChapterStateExtractor()

    from agents.base_agent import AgentOutput

    assert (
        agent.validate(
            AgentOutput(
                success=True,
                data={
                    "chapter_state": {
                        "summary": "主角意识到自己已经入局。",
                        "key_events": ["发现真相", "被迫继续前进"],
                    }
                },
            )
        )
        is True
    )

    assert agent.validate(AgentOutput(success=True, data=None)) is False
