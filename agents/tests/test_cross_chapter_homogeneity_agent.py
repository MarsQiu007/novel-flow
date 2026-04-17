"""Tests for CrossChapterHomogeneityAgent"""

import pytest
from agents.cross_chapter_homogeneity_agent import CrossChapterHomogeneityAgent


def test_homogeneity_agent_initialization():
    """Test CrossChapterHomogeneityAgent initialization"""
    agent = CrossChapterHomogeneityAgent()

    assert agent.name == "CrossChapterHomogeneityAgent"
    assert agent.role == "\u8de8\u7ae0\u8282\u540c\u8d28\u5316\u68c0\u6d4b\u5e08"
    assert agent.model == "qwen-long"


@pytest.mark.asyncio
async def test_execute_low_homogeneity_diverse_chapters():
    """Test with diverse chapters that have low homogeneity"""
    agent = CrossChapterHomogeneityAgent()

    chapters = [
        {
            "chapter_id": 1,
            "chapter_number": 1,
            "title": "\u521d\u5165\u6c5f\u6e56",
            "content": "\u5f20\u4e09\u63a8\u5f00\u6728\u95e8\uff0c\u9662\u5b50\u91cc\u7684\u8001\u69d0\u6811\u843d\u4e86\u4e00\u5730\u9ec4\u53f6\u3002\u4ed6\u8d70\u5230\u4e95\u8fb9\uff0c\u6253\u4e86\u534a\u6876\u6c34\uff0c\u6d17\u8138\u65f6\u770b\u89c1\u6c34\u9762\u5012\u6620\u7740\u81ea\u5df1\u7684\u8138\u3002",
            "characters": ["\u5f20\u4e09", "\u674e\u5a76"],
            "setting": "\u4e00\u4e2a\u666e\u901a\u7684\u519c\u5bb6\u5c0f\u9662",
        },
        {
            "chapter_id": 2,
            "chapter_number": 2,
            "title": "\u5c71\u4e2d\u5947\u9047",
            "content": "\u674e\u56db\u6500\u767b\u9669\u5cf0\uff0c\u4e91\u96fe\u7f2d\u7ed5\u95f4\u5ffd\u89c1\u4e00\u5ea7\u53e4\u5e99\u3002\u5e99\u95e8\u534a\u63a9\uff0c\u91cc\u9762\u4f20\u51fa\u4f4e\u6c89\u7684\u8bf5\u7ecf\u58f0\u3002\u4ed6\u5c0f\u5fc3\u7ffc\u7ffc\u5730\u8d70\u8fdb\u53bb\uff0c\u770b\u89c1\u4e00\u4f4d\u767d\u53d1\u8001\u50e7\u6b63\u5728\u6253\u5750\u3002",
            "characters": ["\u674e\u56db", "\u8001\u50e7"],
            "setting": "\u4e91\u96fe\u7f2d\u7ed5\u7684\u9ad8\u5c71\u53e4\u5e99",
        },
        {
            "chapter_id": 3,
            "chapter_number": 3,
            "title": "\u57ce\u4e2d\u98ce\u6ce2",
            "content": "\u738b\u4e94\u8d70\u5728\u7e41\u534e\u7684\u8857\u9053\u4e0a\uff0c\u4e24\u65c1\u5546\u94fa\u6797\u7acb\uff0c\u53eb\u5356\u58f0\u6b64\u8d77\u5f7c\u4f0f\u3002\u5ffd\u7136\u524d\u65b9\u4f20\u6765\u4e00\u9635\u55a7\u54d7\uff0c\u4e00\u7fa4\u4eba\u56f4\u5728\u4e00\u8d77\u770b\u70ed\u95f9\u3002",
            "characters": ["\u738b\u4e94"],
            "setting": "\u7e41\u534e\u7684\u57ce\u5e02\u8857\u9053",
        },
        {
            "chapter_id": 4,
            "chapter_number": 4,
            "title": "\u6d77\u4e0a\u5192\u9669",
            "content": "\u8d75\u516d\u7ad9\u5728\u8239\u5934\uff0c\u6d77\u98ce\u5439\u62c2\u7740\u4ed6\u7684\u8863\u895f\u3002\u8fdc\u5904\u6d77\u5929\u4e00\u8272\uff0c\u51e0\u53ea\u6d77\u9e25\u5728\u8239\u8fb9\u76d8\u65cb\u3002\u8239\u957f\u544a\u8bc9\u4ed6\uff0c\u524d\u65b9\u6709\u4e00\u7247\u6697\u7901\u533a\u3002",
            "characters": ["\u8d75\u516d", "\u8239\u957f"],
            "setting": "\u832b\u832b\u5927\u6d77\u4e0a\u7684\u822a\u8239",
        },
    ]

    output = await agent.execute({"chapters": chapters, "genre": "\u6b66\u4fa0"})

    assert output.success is True
    assert output.data is not None
    assert "homogeneity_score" in output.data
    assert "repeated_elements" in output.data
    assert 0 <= output.data["homogeneity_score"] <= 100
    # Diverse chapters should have low homogeneity
    assert output.data["homogeneity_score"] < 50


@pytest.mark.asyncio
async def test_execute_high_homogeneity_repetitive_chapters():
    """Test with highly repetitive chapters"""
    agent = CrossChapterHomogeneityAgent()

    # Nearly identical chapters
    repetitive_content = """
\u547d\u8fd0\u7684\u9f7f\u8f6e\u5f00\u59cb\u8f6c\u52a8\uff0c\u4ed6\u5fc3\u4e2d\u6d8c\u8d77\u4e00\u80a1\u83ab\u540d\u7684\u611f\u52a8\u3002
\u4eff\u4f5b\u770b\u5230\u4e86\u661f\u8fb0\u5927\u6d77\uff0c\u5b9b\u5982\u4e00\u5e45\u753b\u822c\u7f8e\u4e3d\u3002
\u7136\u800c\u4ed6\u4e0d\u77e5\u9053\u7684\u662f\uff0c\u8fd9\u4e00\u5207\u624d\u521a\u521a\u5f00\u59cb\u3002
\u4ed6\u7a81\u7834\u5883\u754c\uff0c\u6240\u6709\u4eba\u90fd\u9707\u60ca\u4e86\u3002
"""

    chapters = [
        {
            "chapter_id": i,
            "chapter_number": i,
            "title": f"\u7b2c{i}\u7ae0",
            "content": repetitive_content,
            "characters": ["\u4e3b\u89d2"],
            "setting": "\u4fee\u70bc\u4e4b\u5730",
        }
        for i in range(1, 6)
    ]

    output = await agent.execute({"chapters": chapters, "genre": "\u7384\u5e7b"})

    assert output.success is True
    assert output.data is not None
    # Highly repetitive chapters should have high homogeneity
    assert output.data["homogeneity_score"] > 50
    assert len(output.data["repeated_elements"]) > 0


@pytest.mark.asyncio
async def test_execute_missing_chapters():
    """Test with missing chapters field"""
    agent = CrossChapterHomogeneityAgent()

    output = await agent.execute({"genre": "\u7384\u5e7b"})

    assert output.success is False
    assert output.error is not None
    assert "chapters" in output.error


@pytest.mark.asyncio
async def test_execute_empty_chapters_list():
    """Test with empty chapters list"""
    agent = CrossChapterHomogeneityAgent()

    output = await agent.execute({"chapters": [], "genre": "\u7384\u5e7b"})

    assert output.success is False
    assert output.error is not None


@pytest.mark.asyncio
async def test_execute_single_chapter():
    """Test with only one chapter - should return early"""
    agent = CrossChapterHomogeneityAgent()

    output = await agent.execute(
        {
            "chapters": [
                {
                    "chapter_id": 1,
                    "chapter_number": 1,
                    "title": "\u7b2c\u4e00\u7ae0",
                    "content": "\u8fd9\u662f\u552f\u4e00\u7684\u4e00\u7ae0\u5185\u5bb9\u3002",
                }
            ]
        }
    )

    assert output.success is True
    assert output.data is not None
    assert output.data["homogeneity_score"] == 0
    assert output.data["passes_threshold"] is True


@pytest.mark.asyncio
async def test_execute_with_model_config():
    """Test execute with model config"""
    agent = CrossChapterHomogeneityAgent()

    chapters = [
        {
            "chapter_id": 1,
            "chapter_number": 1,
            "title": "\u7b2c\u4e00\u7ae0",
            "content": "\u5f20\u4e09\u63a8\u5f00\u95e8\uff0c\u770b\u89c1\u684c\u4e0a\u653e\u7740\u4e00\u5c01\u4fe1\u3002",
        },
        {
            "chapter_id": 2,
            "chapter_number": 2,
            "title": "\u7b2c\u4e8c\u7ae0",
            "content": "\u674e\u56db\u8d70\u5728\u8857\u4e0a\uff0c\u5ffd\u7136\u542c\u89c1\u6709\u4eba\u558a\u4ed6\u3002",
        },
    ]

    output = await agent.execute(
        {
            "chapters": chapters,
            "genre": "\u73b0\u5b9e",
            "modelConfig": {
                "apiKey": "test-key",
                "apiEndpoint": "https://test.endpoint",
                "modelName": "test-model",
            },
        }
    )

    assert output.success is True
    assert output.data is not None


@pytest.mark.asyncio
async def test_execute_detects_conflict_pattern_repetition():
    """Test that conflict pattern repetition is detected across chapters"""
    agent = CrossChapterHomogeneityAgent()

    # Chapters all using the same conflict pattern (\u6218\u6597\u51b2\u7a81)
    chapters = [
        {
            "chapter_id": i,
            "chapter_number": i,
            "title": f"\u7b2c{i}\u7ae0",
            "content": f"\u7b2c{i}\u7ae0\u7684\u5185\u5bb9\u3002\u4e24\u4eba\u5c55\u5f00\u6fc0\u70c8\u7684\u6218\u6597\uff0c\u4ea4\u624b\u6570\u5341\u56de\u5408\uff0c\u653b\u51fb\u4e0e\u9632\u5fa1\u4ea4\u66ff\u8fdb\u884c\u3002",
        }
        for i in range(1, 6)
    ]

    output = await agent.execute({"chapters": chapters, "genre": "\u7384\u5e7b"})

    assert output.success is True
    assert output.data is not None
    # Should detect repeated conflict patterns
    assert output.data["plot_repetition"] > 0


@pytest.mark.asyncio
async def test_execute_detects_world_setting_repetition():
    """Test that world setting repetition is detected"""
    agent = CrossChapterHomogeneityAgent()

    # Chapters all using the same world setting patterns
    chapters = [
        {
            "chapter_id": i,
            "chapter_number": i,
            "title": f"\u7b2c{i}\u7ae0",
            "content": f"\u7b2c{i}\u7ae0\u3002\u4ed6\u611f\u53d7\u7740\u4f53\u5185\u7684\u7075\u529b\uff0c\u5883\u754c\u53c8\u63d0\u5347\u4e86\u4e00\u5c42\u3002\u5b97\u95e8\u957f\u8001\u4eec\u7eb7\u7eb7\u6295\u6765\u60ca\u8bb6\u7684\u76ee\u5149\u3002",
        }
        for i in range(1, 6)
    ]

    output = await agent.execute({"chapters": chapters, "genre": "\u7384\u5e7b"})

    assert output.success is True
    assert output.data is not None
    # Should detect repeated world setting patterns
    assert output.data["setting_repetition"] > 0


@pytest.mark.asyncio
async def test_execute_detects_behavior_pattern_repetition():
    """Test that character behavior pattern repetition is detected"""
    agent = CrossChapterHomogeneityAgent()

    # Chapters all using the same character behavior patterns
    chapters = [
        {
            "chapter_id": i,
            "chapter_number": i,
            "title": f"\u7b2c{i}\u7ae0",
            "content": f"\u7b2c{i}\u7ae0\u3002\u4ed6\u51b7\u7b11\u4e00\u58f0\uff0c\u773c\u4e2d\u95ea\u8fc7\u6124\u6012\u3002\u6240\u6709\u4eba\u90fd\u9707\u60ca\u4e86\uff0c\u76ee\u77aa\u53e3\u5446\u5730\u770b\u7740\u8fd9\u4e00\u5e55\u3002",
        }
        for i in range(1, 6)
    ]

    output = await agent.execute({"chapters": chapters, "genre": "\u7384\u5e7b"})

    assert output.success is True
    assert output.data is not None
    # Should detect repeated behavior patterns
    assert output.data["character_repetition"] > 0


def test_validate_valid_output():
    """Test validate method with valid output"""
    agent = CrossChapterHomogeneityAgent()

    from agents.base_agent import AgentOutput

    valid_output = AgentOutput(
        success=True,
        data={
            "homogeneity_score": 30,
            "repeated_elements": [],
            "plot_repetition": 20,
            "character_repetition": 15,
            "setting_repetition": 10,
        },
    )
    assert agent.validate(valid_output) is True


def test_validate_missing_homogeneity_score():
    """Test validate with missing homogeneity_score"""
    agent = CrossChapterHomogeneityAgent()

    from agents.base_agent import AgentOutput

    invalid_output = AgentOutput(
        success=True,
        data={"repeated_elements": []},
    )
    assert agent.validate(invalid_output) is False


def test_validate_missing_repeated_elements():
    """Test validate with missing repeated_elements"""
    agent = CrossChapterHomogeneityAgent()

    from agents.base_agent import AgentOutput

    invalid_output = AgentOutput(
        success=True,
        data={"homogeneity_score": 30},
    )
    assert agent.validate(invalid_output) is False


def test_validate_score_out_of_range():
    """Test validate with score out of range"""
    agent = CrossChapterHomogeneityAgent()

    from agents.base_agent import AgentOutput

    invalid_output = AgentOutput(
        success=True,
        data={
            "homogeneity_score": 150,
            "repeated_elements": [],
        },
    )
    assert agent.validate(invalid_output) is False


def test_validate_negative_score():
    """Test validate with negative score"""
    agent = CrossChapterHomogeneityAgent()

    from agents.base_agent import AgentOutput

    invalid_output = AgentOutput(
        success=True,
        data={
            "homogeneity_score": -10,
            "repeated_elements": [],
        },
    )
    assert agent.validate(invalid_output) is False


def test_validate_repeated_elements_not_list():
    """Test validate with repeated_elements not a list"""
    agent = CrossChapterHomogeneityAgent()

    from agents.base_agent import AgentOutput

    invalid_output = AgentOutput(
        success=True,
        data={
            "homogeneity_score": 30,
            "repeated_elements": "not a list",
        },
    )
    assert agent.validate(invalid_output) is False


def test_validate_failed_output():
    """Test validate with failed output"""
    agent = CrossChapterHomogeneityAgent()

    from agents.base_agent import AgentOutput

    failed_output = AgentOutput(success=False, error="test error")
    assert agent.validate(failed_output) is False


def test_fallback_strategy():
    """Test fallback strategy"""
    agent = CrossChapterHomogeneityAgent()

    strategy = agent.get_fallback_strategy()

    assert strategy == "skip"


def test_jaccard_similarity():
    """Test _jaccard_similarity method"""
    agent = CrossChapterHomogeneityAgent()

    # Identical sets
    assert agent._jaccard_similarity({"a", "b"}, {"a", "b"}) == 1.0

    # No overlap
    assert agent._jaccard_similarity({"a", "b"}, {"c", "d"}) == 0.0

    # Partial overlap
    sim = agent._jaccard_similarity({"a", "b", "c"}, {"b", "c", "d"})
    assert 0 < sim < 1

    # Empty sets
    assert agent._jaccard_similarity(set(), {"a", "b"}) == 0.0
    assert agent._jaccard_similarity({"a", "b"}, set()) == 0.0
    assert agent._jaccard_similarity(set(), set()) == 0.0


def test_build_shingles():
    """Test _build_shingles method"""
    agent = CrossChapterHomogeneityAgent()

    # Normal text
    shingles = agent._build_shingles("abcd", 2)
    assert "ab" in shingles
    assert "bc" in shingles
    assert "cd" in shingles

    # Short text
    shingles = agent._build_shingles("ab", 4)
    assert len(shingles) == 1

    # Empty text
    shingles = agent._build_shingles("", 4)
    assert len(shingles) == 0


def test_normalize_text():
    """Test _normalize_text method"""
    agent = CrossChapterHomogeneityAgent()

    # Should remove punctuation and whitespace
    result = agent._normalize_text("hello, world!")
    assert result == "helloworld"

    # Should handle Chinese text
    result = agent._normalize_text("\u4f60\u597d\u4e16\u754c")
    assert "\u4f60\u597d\u4e16\u754c" in result


def test_calculate_homogeneity_score():
    """Test _calculate_homogeneity_score method"""
    agent = CrossChapterHomogeneityAgent()

    # All zero repetition
    score = agent._calculate_homogeneity_score(
        {"repetition_percentage": 0},
        {"repetition_percentage": 0},
        {"repetition_percentage": 0},
    )
    assert score == 0

    # All 100% repetition
    score = agent._calculate_homogeneity_score(
        {"repetition_percentage": 100},
        {"repetition_percentage": 100},
        {"repetition_percentage": 100},
    )
    assert score == 100

    # Mixed scores
    # 50*0.4 + 30*0.35 + 20*0.25 = 20 + 10.5 + 5 = 35.5 -> 36
    score = agent._calculate_homogeneity_score(
        {"repetition_percentage": 50},
        {"repetition_percentage": 30},
        {"repetition_percentage": 20},
    )
    assert score == 36


@pytest.mark.asyncio
async def test_threshold_check():
    """Test that threshold check works correctly"""
    agent = CrossChapterHomogeneityAgent()

    # Low homogeneity chapters - very diverse content
    chapters = [
        {
            "chapter_id": 1,
            "chapter_number": 1,
            "title": "\u7b2c\u4e00\u7ae0",
            "content": "\u5f20\u4e09\u63a8\u5f00\u6728\u95e8\uff0c\u9662\u5b50\u91cc\u7684\u8001\u69d0\u6811\u843d\u4e86\u4e00\u5730\u9ec4\u53f6\u3002\u4ed6\u8d70\u5230\u4e95\u8fb9\uff0c\u6253\u4e86\u534a\u6876\u6c34\uff0c\u6d17\u8138\u65f6\u770b\u89c1\u6c34\u9762\u5012\u6620\u7740\u81ea\u5df1\u7684\u8138\u3002\u9694\u58c1\u4f20\u6765\u674e\u5a76\u558a\u5b69\u5b50\u5403\u996d\u7684\u58f0\u97f3\uff0c\u60a0\u957f\u800c\u719f\u6089\u3002\u4ed6\u64e6\u5e72\u8138\uff0c\u8d70\u8fdb\u53a8\u623f\uff0c\u7076\u53f0\u4e0a\u8fd8\u6e29\u7740\u4e00\u7897\u7ca5\u3002",
        },
        {
            "chapter_id": 2,
            "chapter_number": 2,
            "title": "\u7b2c\u4e8c\u7ae0",
            "content": "\u674e\u56db\u6500\u767b\u9669\u5cf0\uff0c\u4e91\u96fe\u7f2d\u7ed5\u95f4\u5ffd\u89c1\u4e00\u5ea7\u53e4\u5e99\u3002\u5e99\u95e8\u534a\u63a9\uff0c\u91cc\u9762\u4f20\u51fa\u4f4e\u6c89\u7684\u8bf5\u7ecf\u58f0\u3002\u4ed6\u5c0f\u5fc3\u7ffc\u7ffc\u5730\u8d70\u8fdb\u53bb\uff0c\u770b\u89c1\u4e00\u4f4d\u767d\u53d1\u8001\u50e7\u6b63\u5728\u6253\u5750\u3002\u8001\u50e7\u7741\u5f00\u773c\u775b\uff0c\u5fae\u5fae\u4e00\u7b11\uff0c\u4eff\u4f5b\u65e9\u5df2\u77e5\u9053\u4ed6\u4f1a\u6765\u3002",
        },
        {
            "chapter_id": 3,
            "chapter_number": 3,
            "title": "\u7b2c\u4e09\u7ae0",
            "content": "\u738b\u4e94\u8d70\u5728\u7e41\u534e\u7684\u8857\u9053\u4e0a\uff0c\u4e24\u65c1\u5546\u94fa\u6797\u7acb\uff0c\u53eb\u5356\u58f0\u6b64\u8d77\u5f7c\u4f0f\u3002\u5ffd\u7136\u524d\u65b9\u4f20\u6765\u4e00\u9635\u55a7\u54d7\uff0c\u4e00\u7fa4\u4eba\u56f4\u5728\u4e00\u8d77\u770b\u70ed\u95f9\u3002\u4ed6\u6324\u8fdb\u53bb\u4e00\u770b\uff0c\u539f\u6765\u662f\u4e24\u4e2a\u6b66\u8005\u5728\u6bd4\u6b66\u3002\u53cc\u65b9\u62f3\u811a\u76f8\u52a0\uff0c\u62db\u5f0f\u7cbe\u5999\u3002",
        },
    ]

    output = await agent.execute({"chapters": chapters, "genre": "\u73b0\u5b9e"})

    assert output.data["passes_threshold"] is True
    assert output.data["threshold"] == 65


@pytest.mark.asyncio
async def test_repeated_elements_structure():
    """Test that repeated_elements has correct structure"""
    agent = CrossChapterHomogeneityAgent()

    # Create chapters with some repetition to trigger elements
    repetitive_content = """
\u4ed6\u51b7\u7b11\u4e00\u58f0\uff0c\u773c\u4e2d\u95ea\u8fc7\u6124\u6012\u3002\u6218\u6597\u5f00\u59cb\u4e86\uff0c\u4e24\u4eba\u4ea4\u624b\u6570\u5341\u56de\u5408\u3002
\u611f\u53d7\u7740\u4f53\u5185\u7684\u7075\u529b\uff0c\u5883\u754c\u53c8\u63d0\u5347\u4e86\u4e00\u5c42\u3002
"""

    chapters = [
        {
            "chapter_id": i,
            "chapter_number": i,
            "title": f"\u7b2c{i}\u7ae0",
            "content": repetitive_content,
            "characters": ["\u4e3b\u89d2"],
            "setting": "\u4fee\u70bc\u4e4b\u5730",
        }
        for i in range(1, 4)
    ]

    output = await agent.execute({"chapters": chapters, "genre": "\u7384\u5e7b"})

    elements = output.data["repeated_elements"]
    assert isinstance(elements, list)

    # Each element should have type, detail, chapters, severity
    for element in elements:
        assert "type" in element
        assert "detail" in element
        assert "chapters" in element
        assert "severity" in element
        assert element["severity"] in ["low", "medium", "high"]


@pytest.mark.asyncio
async def test_full_book_range_detection():
    """Test that detection covers full book range, not just adjacent chapters"""
    agent = CrossChapterHomogeneityAgent()

    identical_content = """
\u547d\u8fd0\u7684\u9f7f\u8f6e\u5f00\u59cb\u8f6c\u52a8\uff0c\u4ed6\u5fc3\u4e2d\u6d8c\u8d77\u4e00\u80a1\u83ab\u540d\u7684\u611f\u52a8\u3002
\u4eff\u4f5b\u770b\u5230\u4e86\u661f\u8fb0\u5927\u6d77\uff0c\u5b9b\u5982\u4e00\u5e45\u753b\u822c\u7f8e\u4e3d\u3002
\u7136\u800c\u4ed6\u4e0d\u77e5\u9053\u7684\u662f\uff0c\u8fd9\u4e00\u5207\u624d\u521a\u521a\u5f00\u59cb\u3002
"""

    chapters = [
        {
            "chapter_id": 1,
            "chapter_number": 1,
            "title": "\u7b2c\u4e00\u7ae0",
            "content": identical_content,
        },
        {
            "chapter_id": 2,
            "chapter_number": 2,
            "title": "\u7b2c\u4e8c\u7ae0",
            "content": "\u7b2c\u4e8c\u7ae0\u7684\u72ec\u7279\u5185\u5bb9\u3002\u8fd9\u91cc\u53d1\u751f\u4e86\u5b8c\u5168\u4e0d\u540c\u7684\u4e8b\u60c5\u3002",
        },
        {
            "chapter_id": 3,
            "chapter_number": 3,
            "title": "\u7b2c\u4e09\u7ae0",
            "content": "\u7b2c\u4e09\u7ae0\u7684\u72ec\u7279\u5185\u5bb9\u3002\u4eba\u7269A\u548c\u4eba\u7269B\u5728\u8ba8\u8bba\u4e00\u4e2a\u5168\u65b0\u7684\u8bdd\u9898\u3002",
        },
        {
            "chapter_id": 4,
            "chapter_number": 4,
            "title": "\u7b2c\u56db\u7ae0",
            "content": "\u7b2c\u56db\u7ae0\u7684\u72ec\u7279\u5185\u5bb9\u3002\u5929\u6c14\u5f88\u597d\uff0c\u9633\u5149\u660e\u5a9a\u3002",
        },
        {
            "chapter_id": 5,
            "chapter_number": 5,
            "title": "\u7b2c\u4e94\u7ae0",
            "content": identical_content,
        },
    ]

    output = await agent.execute({"chapters": chapters, "genre": "\u7384\u5e7b"})

    assert output.success is True
    # Should detect similarity between chapter 1 and 5 (non-adjacent)
    high_sim_pairs = output.data.get("high_similarity_pairs", [])
    # Find the pair between chapters 1 and 5
    found_non_adjacent = False
    for pair in high_sim_pairs:
        if pair["chapter_a_number"] == 1 and pair["chapter_b_number"] == 5:
            found_non_adjacent = True
            break
    assert found_non_adjacent, "Should detect similarity between non-adjacent chapters 1 and 5"


@pytest.mark.asyncio
async def test_quality_score_inverse_of_homogeneity():
    """Test that quality_score is inverse of homogeneity_score"""
    agent = CrossChapterHomogeneityAgent()

    repetitive_content = "\u547d\u8fd0\u7684\u9f7f\u8f6e\u5f00\u59cb\u8f6c\u52a8\uff0c\u4ed6\u5fc3\u4e2d\u6d8c\u8d77\u4e00\u80a1\u83ab\u540d\u7684\u611f\u52a8\u3002" * 10

    chapters = [
        {
            "chapter_id": i,
            "chapter_number": i,
            "title": f"\u7b2c{i}\u7ae0",
            "content": repetitive_content,
        }
        for i in range(1, 4)
    ]

    output = await agent.execute({"chapters": chapters, "genre": "\u7384\u5e7b"})

    homogeneity = output.data["homogeneity_score"]
    quality = output.quality_score

    # quality_score should be 100 - homogeneity_score
    assert quality == max(0, 100 - homogeneity)


@pytest.mark.asyncio
async def test_chapter_pairs_analyzed():
    """Test that correct number of chapter pairs are analyzed"""
    agent = CrossChapterHomogeneityAgent()

    # With 4 chapters, there should be C(4,2) = 6 pairs
    chapters = [
        {
            "chapter_id": i,
            "chapter_number": i,
            "title": f"\u7b2c{i}\u7ae0",
            "content": f"\u7b2c{i}\u7ae0\u7684\u72ec\u7279\u5185\u5bb9\u3002",
        }
        for i in range(1, 5)
    ]

    output = await agent.execute({"chapters": chapters, "genre": "\u7384\u5e7b"})

    assert output.data["chapter_pairs_analyzed"] == 6


@pytest.mark.asyncio
async def test_custom_similarity_threshold():
    """Test with custom similarity threshold"""
    agent = CrossChapterHomogeneityAgent()

    chapters = [
        {
            "chapter_id": 1,
            "chapter_number": 1,
            "title": "\u7b2c\u4e00\u7ae0",
            "content": "\u5f20\u4e09\u63a8\u5f00\u95e8\uff0c\u770b\u89c1\u684c\u4e0a\u653e\u7740\u4e00\u5c01\u4fe1\u3002",
        },
        {
            "chapter_id": 2,
            "chapter_number": 2,
            "title": "\u7b2c\u4e8c\u7ae0",
            "content": "\u5f20\u4e09\u63a8\u5f00\u95e8\uff0c\u770b\u89c1\u684c\u4e0a\u653e\u7740\u4e00\u5c01\u4fe1\u3002",
        },
    ]

    # With very high threshold, fewer pairs should be flagged
    output_high = await agent.execute(
        {"chapters": chapters, "genre": "\u73b0\u5b9e", "similarity_threshold": 0.9}
    )

    # With very low threshold, more pairs should be flagged
    output_low = await agent.execute(
        {"chapters": chapters, "genre": "\u73b0\u5b9e", "similarity_threshold": 0.01}
    )

    assert output_high.success is True
    assert output_low.success is True
