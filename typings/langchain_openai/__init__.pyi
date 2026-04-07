from typing import Any

class ChatOpenAI:
    def __init__(
        self,
        *args: Any,
        model: str,
        openai_api_key: str | None = ...,
        openai_api_base: str | None = ...,
        temperature: float | None = ...,
        **kwargs: Any,
    ) -> None: ...
    async def ainvoke(self, input: Any) -> Any: ...
