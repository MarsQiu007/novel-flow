#!/usr/bin/env python3
"""
Agent Runner - Entry point for executing individual agents

This script is called by the backend StepExecutor via subprocess.
It receives JSON input via stdin, executes the specified agent, and returns JSON output.

Usage:
    python run_agent.py
    (JSON input is passed via stdin)
"""

import os
import sys
import json
import asyncio
from typing import Dict, Any


def sanitize_proxy_environment() -> None:
    """清理会导致 httpx / ChatOpenAI 校验失败的代理变量。"""
    proxy_keys = (
        "OPENAI_PROXY",
        "openai_proxy",
        "HTTP_PROXY",
        "http_proxy",
        "HTTPS_PROXY",
        "https_proxy",
        "ALL_PROXY",
        "all_proxy",
    )

    for key in proxy_keys:
        value = os.environ.get(key)
        if not value:
            continue

        normalized = value.strip()
        if normalized.startswith("socks://"):
            os.environ.pop(key, None)


sanitize_proxy_environment()

# Import all agents - PYTHONPATH is set to include agents/src
from agents.outline_agent import OutlineAgent
from agents.character_agent import CharacterAgent
from agents.volume_outline_agent import VolumeOutlineAgent
from agents.chapter_outline_agent import ChapterOutlineAgent
from agents.chapter_state_extractor import ChapterStateExtractor
from agents.content_generation_agent import ContentGenerationAgent
from agents.faction_design_agent import FactionDesignAgent
from agents.world_refresh_agent import WorldRefreshAgent
from agents.character_refresh_agent import CharacterRefreshAgent
from agents.plot_optimization_agent import PlotOptimizationAgent
from agents.style_consistency_agent import StyleConsistencyAgent
from agents.character_consistency_agent import CharacterConsistencyAgent
from agents.quality_supervisor_agent import QualitySupervisorAgent
from agents.final_approval_agent import FinalApprovalAgent
from agents.polish_agent import PolishAgent
from agents.reader_agent import ReaderAgent


def get_agent(agent_type: str):
    """Get agent instance by type"""
    agents = {
        "OutlineAgent": OutlineAgent,
        "FactionDesignAgent": FactionDesignAgent,
        "CharacterAgent": CharacterAgent,
        "VolumeOutlineAgent": VolumeOutlineAgent,
        "ChapterOutlineAgent": ChapterOutlineAgent,
        "ChapterStateExtractor": ChapterStateExtractor,
        "ContentGenerationAgent": ContentGenerationAgent,
        "WorldRefreshAgent": WorldRefreshAgent,
        "CharacterRefreshAgent": CharacterRefreshAgent,
        "PlotOptimizationAgent": PlotOptimizationAgent,
        "StyleConsistencyAgent": StyleConsistencyAgent,
        "CharacterConsistencyAgent": CharacterConsistencyAgent,
        "PolishAgent": PolishAgent,
        "FinalApprovalAgent": FinalApprovalAgent,
        "ReaderAgent": ReaderAgent,
    }

    agent_class = agents.get(agent_type)
    if not agent_class:
        raise ValueError(f"Unknown agent type: {agent_type}")

    return agent_class()


def emit_protocol_event(payload: Dict[str, Any]) -> None:
    print(json.dumps(payload, ensure_ascii=False), flush=True)


async def execute_agent(input_data: Dict[str, Any]) -> Dict[str, Any]:
    """Execute the agent specified in input_data"""
    agent_type = input_data.get("agentType")

    if not agent_type:
        return {"success": False, "error": "Missing agentType in input"}

    try:
        agent = get_agent(agent_type)

        stream_meta = input_data.get("streamMeta") or {}

        def emit_stream_chunk(chunk: str):
            emit_protocol_event(
                {
                    "type": "chunk",
                    "streamType": stream_meta.get("streamType"),
                    "projectId": stream_meta.get("projectId"),
                    "chapterId": stream_meta.get("chapterId"),
                    "volumeNumber": stream_meta.get("volumeNumber"),
                    "chapterNumber": stream_meta.get("chapterNumber"),
                    "agentType": agent_type,
                    "chunk": chunk,
                }
            )

        agent.set_stream_callback(emit_stream_chunk)

        # Set model config if provided
        model_config = input_data.get("modelConfig")
        if model_config:
            agent.set_model_config(model_config)

        agent.set_runtime_context(
            agent_profile=input_data.get("agentProfile"),
            memory_snapshot=input_data.get("memorySnapshot"),
            style_profile=input_data.get("styleProfile"),
            verification_profile=input_data.get("verificationProfile"),
            allowed_skills=input_data.get("allowedSkills"),
        )

        # Convert camelCase to snake_case for Python agents
        # This handles field name differences between TypeScript and Python
        python_input = convert_camel_to_snake(input_data)

        # Execute agent
        result = await agent.execute(python_input)

        # Convert AgentOutput to dict
        output = {
            "success": result.success,
            "result": result.data,
            "qualityScore": result.quality_score or 75,
            "error": result.error,
            "metadata": result.metadata or agent.build_execution_metadata(),
            "tokenUsage": result.token_usage or 0,
        }

        emit_protocol_event({"type": "result", "payload": output})

        return output

    except Exception as e:
        output = {
            "success": False,
            "error": f"Agent execution failed: {str(e)}",
            "qualityScore": 0,
            "tokenUsage": 0,
        }
        emit_protocol_event({"type": "result", "payload": output})
        return output


def convert_camel_to_snake(data: Dict[str, Any]) -> Dict[str, Any]:
    """Convert camelCase keys to snake_case for Python compatibility"""
    import re

    def camel_to_snake(name: str) -> str:
        # Convert camelCase to snake_case
        s1 = re.sub("(.)([A-Z][a-z]+)", r"\1_\2", name)
        return re.sub("([a-z0-9])([A-Z])", r"\1_\2", s1).lower()

    result = {}
    for key, value in data.items():
        snake_key = camel_to_snake(key)
        result[snake_key] = value

    return result


def main():
    """Main entry point - reads JSON from stdin, executes agent, outputs JSON"""
    try:
        # Read JSON input from stdin
        input_json = sys.stdin.read()

        if not input_json:
            output = {
                "success": False,
                "error": "No input provided",
                "qualityScore": 0,
                "tokenUsage": 0,
            }
            emit_protocol_event({"type": "result", "payload": output})
            sys.exit(1)

        # Parse input
        input_data = json.loads(input_json)

        print(
            f"[AgentRunner] Starting agent: {input_data.get('agentType')}",
            file=sys.stderr,
        )
        print(f"[AgentRunner] Input keys: {list(input_data.keys())}", file=sys.stderr)

        # Execute agent asynchronously
        output = asyncio.run(execute_agent(input_data))

        if output.get("success"):
            print(f"[AgentRunner] Agent completed successfully", file=sys.stderr)
            sys.exit(0)
        else:
            print(f"[AgentRunner] Agent failed: {output.get('error')}", file=sys.stderr)
            sys.exit(0)  # Exit 0 anyway, error is in JSON

    except json.JSONDecodeError as e:
        output = {
            "success": False,
            "error": f"Invalid JSON input: {str(e)}",
            "qualityScore": 0,
            "tokenUsage": 0,
        }
        emit_protocol_event({"type": "result", "payload": output})
        sys.exit(1)

    except Exception as e:
        output = {
            "success": False,
            "error": f"Unexpected error: {str(e)}",
            "qualityScore": 0,
            "tokenUsage": 0,
        }
        emit_protocol_event({"type": "result", "payload": output})
        sys.exit(1)


if __name__ == "__main__":
    main()
