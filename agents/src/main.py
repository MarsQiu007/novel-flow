"""Main entry point for the agent system"""

import os
import asyncio
from dotenv import load_dotenv
from crew.novel_crew import NovelCreationCrew

# Load environment variables
load_dotenv()


async def main():
    """Main function to demonstrate novel creation"""

    print("=" * 60)
    print("🤖 Novel Flow Agent System")
    print("=" * 60)
    print(f"Version: 0.1.0")
    print(f"API Key configured: {'Yes' if os.getenv('ALIBABA_BAILIAN_API_KEY') else 'No'}")
    print(f"API Endpoint: {os.getenv('ALIBABA_BAILIAN_OPENAI_ENDPOINT', 'Not set')}")
    print("=" * 60)

    # Check if API key is configured
    if not os.getenv('ALIBABA_BAILIAN_API_KEY'):
        print("\n⚠️  Warning: ALIBABA_BAILIAN_API_KEY not set")
        print("   Please set it in .env file or environment variables")
        print("   Copy .env.example to .env and configure your API key")
        return

    # Create the crew
    print("\n🚀 Initializing Novel Creation Crew...")
    crew = NovelCreationCrew()

    # Show workflow status
    status = crew.get_workflow_status()
    print(f"\n📊 Workflow Status: {status['status']}")
    print(f"   Agents configured:")
    for agent_type, agent_name in status['agents'].items():
        print(f"   - {agent_type}: {agent_name}")

    # Example: Create a novel
    print("\n" + "=" * 60)
    print("📖 Starting Novel Creation Demo")
    print("=" * 60)

    result = await crew.create_novel(
        user_input="一个少年在修仙世界中，从凡人成长为至强者的故事",
        genre="玄幻",
        target_word_count=9000,  # Small demo
        chapter_count=3
    )

    if "error" in result:
        print(f"\n❌ Error: {result['error']}")
    else:
        print("\n" + "=" * 60)
        print("✅ Novel Creation Complete!")
        print("=" * 60)
        print(f"📊 Summary:")
        print(f"   - Outline: {'✅' if result['outline'] else '❌'}")
        print(f"   - Characters: {'✅' if result['characters'] else '❌'}")
        print(f"   - Chapters: {len(result['chapters'])} generated")
        print(f"   - Total words: {result['total_word_count']}")
        print(f"   - Quality scores: {result['quality_scores']}")


if __name__ == "__main__":
    asyncio.run(main())