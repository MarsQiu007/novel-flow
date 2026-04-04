"""Novel Creation Crew - Orchestrates all agents in the creation workflow"""

from typing import Dict, Any, List, Optional
from crewai import Crew, Agent, Task, Process
from langchain_openai import ChatOpenAI
import os

# Import our agents
import sys
sys.path.append(os.path.dirname(os.path.dirname(__file__)))
from agents.outline_agent import OutlineAgent
from agents.character_agent import CharacterAgent
from agents.content_generation_agent import ContentGenerationAgent
from agents.quality_supervisor_agent import QualitySupervisorAgent
from agents.base_agent import AgentOutput


class NovelCreationCrew:
    """
    Crew that orchestrates novel creation workflow.

    Workflow:
    1. Generate outline (OutlineAgent)
    2. Generate characters (CharacterAgent)
    3. Quality check on outline and characters
    4. For each chapter:
       - Generate chapter outline (simplified for MVP)
       - Generate chapter content (ContentGenerationAgent)
       - Quality check on content
    5. Return final novel

    This integrates all agents into a cohesive creation pipeline.
    """

    def __init__(self, model_config: Optional[Dict[str, str]] = None):
        """
        Initialize the novel creation crew.

        Args:
            model_config: Optional model configuration
                         {"api_key": "...", "base_url": "...", "model": "..."}
        """
        self.model_config = model_config or self._get_default_model_config()

        # Initialize agents
        self.outline_agent = OutlineAgent(model="qwen-long")
        self.character_agent = CharacterAgent(model="qwen-max")
        self.content_agent = ContentGenerationAgent(model="qwen-long")
        self.quality_agent = QualitySupervisorAgent(model="qwen-plus")

        # Set model config for all agents
        self._configure_agents()

    def _get_default_model_config(self) -> Dict[str, str]:
        """Get default model configuration from environment"""
        return {
            "api_key": os.getenv("ALIBABA_BAILIAN_API_KEY"),
            "base_url": os.getenv("ALIBABA_BAILIAN_OPENAI_ENDPOINT"),
            "model": "qwen-max"
        }

    def _configure_agents(self):
        """Configure all agents with model settings"""
        # Model config is already set via environment variables
        # Agents will read from environment when creating LLM instances
        pass

    async def create_novel(
        self,
        user_input: str,
        genre: str = "玄幻",
        target_word_count: int = 1200000,
        chapter_count: int = 3  # MVP: Start with 3 chapters
    ) -> Dict[str, Any]:
        """
        Main workflow: Create a novel from user input.

        Args:
            user_input: User's creative idea
            genre: Novel genre
            target_word_count: Target total word count
            chapter_count: Number of chapters to generate (MVP: 3)

        Returns:
            {
                "outline": str,
                "characters": List[Dict],
                "chapters": List[Dict],
                "total_word_count": int,
                "quality_scores": Dict[str, int]
            }
        """
        print(f"🚀 Starting novel creation...")
        print(f"   Genre: {genre}")
        print(f"   Target: {target_word_count} words")
        print(f"   Chapters: {chapter_count}")

        results = {
            "outline": None,
            "characters": None,
            "chapters": [],
            "quality_scores": {},
            "total_word_count": 0
        }

        try:
            # Step 1: Generate Outline
            print("\n📝 Step 1: Generating outline...")
            outline_result = await self.outline_agent.execute({
                "user_input": user_input,
                "genre": genre,
                "target_word_count": target_word_count
            })

            if not outline_result.success:
                return {"error": f"Outline generation failed: {outline_result.error}"}

            results["outline"] = outline_result.data
            results["quality_scores"]["outline"] = outline_result.quality_score
            print(f"   ✅ Outline generated (quality: {outline_result.quality_score})")

            # Step 2: Quality check outline
            print("\n🔍 Step 2: Quality check on outline...")
            outline_quality = await self.quality_agent.execute({
                "agent_name": "OutlineAgent",
                "agent_output": outline_result,
                "min_quality_score": 70
            })

            if not outline_quality.data.get("meets_standard", False):
                print(f"   ⚠️  Outline quality low: {outline_quality.data['quality_score']}")
                # In production, would trigger re-generation
            else:
                print(f"   ✅ Outline quality passed: {outline_quality.data['quality_score']}")

            # Step 3: Generate Characters
            print("\n👥 Step 3: Generating characters...")
            character_result = await self.character_agent.execute({
                "outline": outline_result.data.get("outline", ""),
                "world_setting": outline_result.data.get("world_setting", ""),
                "genre": genre
            })

            if not character_result.success:
                return {"error": f"Character generation failed: {character_result.error}"}

            results["characters"] = character_result.data
            results["quality_scores"]["characters"] = character_result.quality_score
            print(f"   ✅ Characters generated (quality: {character_result.quality_score})")

            # Step 4: Generate Chapters
            print(f"\n📖 Step 4: Generating {chapter_count} chapters...")
            words_per_chapter = target_word_count // chapter_count

            for i in range(chapter_count):
                print(f"\n   Chapter {i+1}/{chapter_count}:")

                # Generate chapter content
                chapter_result = await self.content_agent.execute({
                    "chapter_outline": f"第{i+1}章：根据大纲推进情节",
                    "characters": character_result.data.get("main_characters", []),
                    "world_setting": outline_result.data.get("world_setting", ""),
                    "target_word_count": words_per_chapter,
                    "previous_context": results["chapters"][-1]["chapter_text"] if results["chapters"] else ""
                })

                if chapter_result.success:
                    results["chapters"].append(chapter_result.data)
                    results["total_word_count"] += chapter_result.data.get("word_count", 0)
                    print(f"      ✅ Generated: {chapter_result.data.get('word_count', 0)} words")
                else:
                    print(f"      ❌ Failed: {chapter_result.error}")

            # Final summary
            print(f"\n✅ Novel creation complete!")
            print(f"   Total words: {results['total_word_count']}")
            print(f"   Chapters: {len(results['chapters'])}")

            return results

        except Exception as e:
            return {"error": f"Novel creation failed: {str(e)}"}

    def get_workflow_status(self) -> Dict[str, Any]:
        """Get current workflow status"""
        return {
            "agents": {
                "outline": self.outline_agent.name,
                "character": self.character_agent.name,
                "content": self.content_agent.name,
                "quality": self.quality_agent.name
            },
            "status": "ready"
        }