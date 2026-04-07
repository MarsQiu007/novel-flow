"""Test configuration"""

import sys
import os
from types import SimpleNamespace

# Add project src to path
project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src_path = os.path.join(project_root, "src")
sys.path.insert(0, src_path)


def make_fake_llm(content, total_tokens=100):
    class FakeLLM:
        async def ainvoke(self, messages):
            return SimpleNamespace(
                content=content,
                response_metadata={
                    "token_usage": {
                        "total_tokens": total_tokens,
                        "prompt_tokens": 50,
                        "completion_tokens": total_tokens - 50,
                    }
                },
            )

    return FakeLLM()
