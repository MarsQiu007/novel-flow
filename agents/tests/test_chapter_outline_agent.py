"""Tests for ChapterOutlineAgent"""

import pytest
from conftest import make_fake_llm
from agents.chapter_outline_agent import ChapterOutlineAgent


def test_chapter_outline_agent_initialization():
    """Test ChapterOutlineAgent initialization"""
    agent = ChapterOutlineAgent()

    assert agent.name == "ChapterOutlineAgent"
    assert agent.role == "章节规划师"
    assert agent.goal == "将每卷划分为章节，规划章节情节和关键事件"
    assert agent.model == "qwen-long"


@pytest.mark.asyncio
async def test_chapter_outline_agent_execute(monkeypatch):
    """Test ChapterOutlineAgent execute method"""
    agent = ChapterOutlineAgent()
    chapter_blocks = []
    for chapter_number in range(1, 21):
        chapter_blocks.append(
            f"""【第{chapter_number}章】第{chapter_number}章标题
摘要：第{chapter_number}章围绕主角在第一卷中的阶段任务展开，并推进主线矛盾。
关键事件：主角获得线索{chapter_number}；遭遇阻碍{chapter_number}；埋下后续伏笔{chapter_number}
字数：15000"""
        )
    fake_llm = make_fake_llm("\n\n".join(chapter_blocks))
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    input_data = {
        "volume_outline": {"volume_number": 1, "title": "第一卷"},
        "volume_number": 1,
        "word_count": 300000,
    }

    output = await agent.execute(input_data)

    assert output.success is True
    assert output.data is not None
    assert "chapter_count" in output.data
    assert "chapters" in output.data
    assert output.data["chapter_count"] == 20
    assert isinstance(output.quality_score, int)
    assert 0 <= output.quality_score <= 100
    assert "quality" in output.metadata


@pytest.mark.asyncio
async def test_chapter_outline_agent_clamps_word_count_range(monkeypatch):
    """Test ChapterOutlineAgent clamps chapter word counts into configured range"""
    agent = ChapterOutlineAgent()
    chapter_blocks = []
    for chapter_number, word_count in enumerate([1000, 8000, 2000, 9000], start=1):
        chapter_blocks.append(
            f"""【第{chapter_number}章】第{chapter_number}章标题
摘要：第{chapter_number}章推进关键情节，并为下一章制造悬念。
关键事件：事件A；事件B；事件C
字数：{word_count}"""
        )
    fake_llm = make_fake_llm("\n\n".join(chapter_blocks))
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    output = await agent.execute(
        {
            "volume_outline": {"volume_number": 1, "title": "第一卷"},
            "volume_number": 1,
            "word_count": 16000,
            "chapter_word_count_min": 3000,
            "chapter_word_count_max": 5000,
        }
    )

    assert output.success is True
    assert output.metadata is not None
    assert output.data is not None
    assert output.metadata["chapter_word_count_min"] == 3000
    assert output.metadata["chapter_word_count_max"] == 5000
    assert sum(chapter["word_count"] for chapter in output.data["chapters"]) == 16000
    assert all(
        3000 <= chapter["word_count"] <= 5000 for chapter in output.data["chapters"]
    )


@pytest.mark.asyncio
async def test_chapter_outline_agent_aligns_to_requested_chapter_count(monkeypatch):
    agent = ChapterOutlineAgent()
    fake_llm = make_fake_llm(
        """【第1章】异响初现
摘要：主角第一次接触异常怀表。
关键事件：收到怀表；听到异响
字数：800

【第2章】钟楼封锁
摘要：主角发现自己无法离开钟楼。
关键事件：门锁死；怪影出现
字数：800"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    output = await agent.execute(
        {
            "volume_outline": {"volume_number": 1, "title": "第一卷"},
            "volume_number": 1,
            "word_count": 3000,
            "chapter_count": 3,
            "chapter_word_count_min": 900,
            "chapter_word_count_max": 1200,
        }
    )

    assert output.success is True
    assert output.data is not None
    assert output.data["chapter_count"] == 3
    assert len(output.data["chapters"]) == 3
    assert output.data["chapters"][2]["chapter_number"] == 3
    assert all(chapter.get("opening_style") for chapter in output.data["chapters"])


@pytest.mark.asyncio
async def test_chapter_outline_agent_execute_missing_volume_outline():
    """Test ChapterOutlineAgent execute with missing volume outline"""
    agent = ChapterOutlineAgent()

    input_data = {"volume_number": 1, "word_count": 300000}

    output = await agent.execute(input_data)

    assert output.success is False
    assert output.error is not None


def test_chapter_outline_agent_validate():
    """Test ChapterOutlineAgent validate method"""
    agent = ChapterOutlineAgent()

    from agents.base_agent import AgentOutput

    test_output = AgentOutput(
        success=True, data={"chapter_count": 20, "chapters": [{"chapter_number": 1}]}
    )

    assert agent.validate(test_output) is True

    # Invalid output
    invalid_output = AgentOutput(success=True, data=None)
    assert agent.validate(invalid_output) is False


def test_chapter_outline_agent_fallback_strategy():
    """Test ChapterOutlineAgent fallback strategy"""
    agent = ChapterOutlineAgent()

    strategy = agent.get_fallback_strategy()

    assert strategy == "simplify"


def test_resolve_opening_style_prefers_action_and_aftermath_signals():
    agent = ChapterOutlineAgent()

    assert (
        agent._resolve_opening_style(
            1,
            "林川走火入魔后被迫逃窜",
            ["强行突破", "遭遇追杀"],
        )
        == "action_hook"
    )
    assert (
        agent._resolve_opening_style(
            2,
            "林川侥幸未死，在崖底清点代价",
            ["余波未平", "检查伤势"],
        )
        == "aftermath_hook"
    )


def test_apply_opening_style_variation_avoids_repeating_recent_styles():
    agent = ChapterOutlineAgent()

    chapters = [
        {
            "chapter_number": 1,
            "title": "第一章",
            "summary": "发现秘密",
            "key_events": ["发现秘密"],
            "opening_style": "mystery_reveal",
        },
        {
            "chapter_number": 2,
            "title": "第二章",
            "summary": "再次发现线索",
            "key_events": ["得到线索"],
            "opening_style": "mystery_reveal",
        },
        {
            "chapter_number": 3,
            "title": "第三章",
            "summary": "又一次逼近真相",
            "key_events": ["逼近真相"],
            "opening_style": "mystery_reveal",
        },
    ]

    varied = agent._apply_opening_style_variation(chapters)
    styles = [chapter["opening_style"] for chapter in varied]

    assert styles[0] == "mystery_reveal"
    assert styles[1] != styles[0]
    assert styles[2] not in {styles[0], styles[1]}


# ------------------------------------------------------------------ #
#  Quality Scoring Tests                                              #
# ------------------------------------------------------------------ #


def test_build_shingles_produces_correct_sets():
    agent = ChapterOutlineAgent()

    shingles = agent._build_shingles("abcde", size=3)
    assert shingles == {"abc", "bcd", "cde"}

    empty = agent._build_shingles("")
    assert empty == set()

    short = agent._build_shingles("ab", size=3)
    assert short == {"ab"}


def test_jaccard_similarity_computes_correctly():
    agent = ChapterOutlineAgent()

    assert agent._jaccard_similarity({"a", "b"}, {"a", "b"}) == 1.0
    assert agent._jaccard_similarity({"a", "b"}, {"c", "d"}) == 0.0
    # Jaccard: intersection=1 (a), union=3 (a,b,c) => 1/3
    assert abs(agent._jaccard_similarity({"a", "b"}, {"a", "c"}) - 1 / 3) < 0.001
    assert agent._jaccard_similarity(set(), {"a"}) == 0.0
    assert agent._jaccard_similarity(set(), set()) == 0.0


def test_compute_summary_differentiation_detects_similar_summaries():
    agent = ChapterOutlineAgent()

    chapters = [
        {"chapter_number": 1, "summary": "主角发现神秘宝藏并踏上冒险之旅"},
        {"chapter_number": 2, "summary": "主角发现神秘宝藏并踏上冒险之旅"},
        {"chapter_number": 3, "summary": "主角在学院中参加比武大会"},
        {"chapter_number": 4, "summary": "主角在学院中参加比武大会"},
    ]

    score, issues = agent._compute_summary_differentiation(chapters)

    assert 0.0 <= score <= 1.0
    assert len(issues) >= 2
    assert any(i["issue"] == "summary_too_similar" for i in issues)


def test_compute_summary_differentiation_all_unique():
    agent = ChapterOutlineAgent()

    chapters = [
        {"chapter_number": 1, "summary": "主角觉醒血脉力量"},
        {"chapter_number": 2, "summary": "学院比武大会开幕"},
        {"chapter_number": 3, "summary": "神秘组织暗中活动"},
        {"chapter_number": 4, "summary": "远古遗迹现世"},
    ]

    score, issues = agent._compute_summary_differentiation(chapters)

    assert score > 0.5
    assert len(issues) == 0


def test_compute_summary_differentiation_single_chapter():
    agent = ChapterOutlineAgent()

    chapters = [{"chapter_number": 1, "summary": "唯一章节"}]
    score, issues = agent._compute_summary_differentiation(chapters)

    assert score == 1.0
    assert len(issues) == 0


def test_detect_event_repetition_finds_repeated_events():
    agent = ChapterOutlineAgent()

    chapters = [
        {"chapter_number": 1, "key_events": ["获得线索", "遭遇阻碍", "埋下伏笔"]},
        {"chapter_number": 2, "key_events": ["获得线索", "遭遇阻碍", "埋下伏笔"]},
        {"chapter_number": 3, "key_events": ["获得线索", "遭遇阻碍", "埋下伏笔"]},
    ]

    score, issues = agent._detect_event_repetition(chapters)

    assert score < 0.5
    assert any(i["issue"] == "event_repetition_too_high" for i in issues)


def test_detect_event_repetition_all_unique():
    agent = ChapterOutlineAgent()

    chapters = [
        {"chapter_number": 1, "key_events": ["觉醒血脉", "突破境界"]},
        {"chapter_number": 2, "key_events": ["比武夺冠", "获得奖励"]},
        {"chapter_number": 3, "key_events": ["探索遗迹", "发现古宝"]},
    ]

    score, issues = agent._detect_event_repetition(chapters)

    assert score == 1.0
    assert len(issues) == 0


def test_detect_event_repetition_missing_events():
    agent = ChapterOutlineAgent()

    chapters = [
        {"chapter_number": 1, "key_events": ["待补充关键事件"]},
        {"chapter_number": 2, "key_events": []},
    ]

    score, issues = agent._detect_event_repetition(chapters)

    assert any(i["issue"] == "missing_events" for i in issues)


def test_compute_opening_variety_detects_repeated_styles():
    agent = ChapterOutlineAgent()

    chapters = [
        {"chapter_number": 1, "opening_style": "action_hook"},
        {"chapter_number": 2, "opening_style": "action_hook"},
        {"chapter_number": 3, "opening_style": "action_hook"},
        {"chapter_number": 4, "opening_style": "dialogue_hook"},
    ]

    score, issues = agent._compute_opening_variety(chapters)

    assert score < 1.0
    assert any(i["issue"] == "opening_style_repeated" for i in issues)


def test_compute_opening_variety_all_unique_in_window():
    agent = ChapterOutlineAgent()

    chapters = [
        {"chapter_number": 1, "opening_style": "action_hook"},
        {"chapter_number": 2, "opening_style": "dialogue_hook"},
        {"chapter_number": 3, "opening_style": "mood_image"},
        {"chapter_number": 4, "opening_style": "mystery_reveal"},
        {"chapter_number": 5, "opening_style": "aftermath_hook"},
    ]

    score, issues = agent._compute_opening_variety(chapters)

    assert score == 1.0
    assert len(issues) == 0


def test_compute_quality_score_returns_valid_range():
    agent = ChapterOutlineAgent()

    chapters = [
        {
            "chapter_number": 1,
            "summary": "主角觉醒血脉力量",
            "key_events": ["觉醒血脉", "突破境界"],
            "opening_style": "action_hook",
        },
        {
            "chapter_number": 2,
            "summary": "学院比武大会开幕",
            "key_events": ["比武开赛", "初战告捷"],
            "opening_style": "dialogue_hook",
        },
        {
            "chapter_number": 3,
            "summary": "神秘组织暗中活动",
            "key_events": ["暗中调查", "发现线索"],
            "opening_style": "mood_image",
        },
    ]

    score, metadata = agent._compute_quality_score(chapters)

    assert 0 <= score <= 100
    assert "differentiation_score" in metadata
    assert "event_uniqueness_score" in metadata
    assert "opening_variety_score" in metadata
    assert "issue_count" in metadata


def test_compute_quality_score_empty_chapters():
    agent = ChapterOutlineAgent()

    score, metadata = agent._compute_quality_score([])

    assert score == 50
    assert metadata["differentiation_score"] == 0.0


@pytest.mark.asyncio
async def test_quality_score_in_execute_output(monkeypatch):
    """Verify that execute returns computed quality score in metadata"""
    agent = ChapterOutlineAgent()
    chapter_blocks = """【第1章】觉醒
摘要：主角觉醒血脉力量，踏上修行之路。
关键事件：血脉觉醒；初次修炼
字数：15000

【第2章】入学
摘要：主角进入学院，结识新朋友。
关键事件：入学测试；结识同伴
字数：15000"""

    fake_llm = make_fake_llm(chapter_blocks)
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    output = await agent.execute(
        {
            "volume_outline": {"volume_number": 1, "title": "第一卷"},
            "volume_number": 1,
            "word_count": 30000,
        }
    )

    assert output.success is True
    assert isinstance(output.quality_score, int)
    assert 0 <= output.quality_score <= 100
    assert output.metadata is not None
    assert "quality" in output.metadata
    quality = output.metadata["quality"]
    assert "differentiation_score" in quality
    assert "event_uniqueness_score" in quality
    assert "opening_variety_score" in quality
