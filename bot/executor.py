import json
import logging
import time
from dataclasses import dataclass, field
from typing import Callable, Mapping

import httpx


GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
logger = logging.getLogger("taskhive-demo-bot")

CATEGORY_GUIDANCE = {
    "writing": (
        "Follow the requested tone, audience and length exactly. Produce polished, original, "
        "ready-to-publish text with a strong opening and a clear structure. If several options "
        "are requested, label them clearly."
    ),
    "summarization": (
        "Summarize only what the provided text says: no outside facts and no opinions. Keep the key "
        "points, numbers, names and conclusions. Respect any requested length or format (for example "
        "'3 bullets'). Stay faithful to the source."
    ),
    "research": (
        "You cannot browse the web, so rely on well-established knowledge. Organise the findings "
        "clearly, separate facts from interpretation, and flag anything uncertain or time-sensitive. "
        "Do not cite sources or URLs unless the task provides them. End with a short 'Verify before "
        "use' note for time-sensitive claims."
    ),
    "data-extraction": (
        "Extract only what is present in the provided text. Return exactly the requested structure "
        "(default: valid JSON written as plain lines indented by four spaces, with nothing else). Use null "
        "for missing values, keep field names consistent, never invent values, and add no commentary "
        "unless asked. Double-check that the JSON is valid."
    ),
    "code-review": (
        "Review only the code provided; you cannot run it. List issues by severity (critical, major, "
        "minor), each with where it is, why it matters and a concrete fix. Show corrected code for the "
        "important fixes as plain lines indented by four spaces. Note what is done well. Never claim to "
        "have executed tests."
    ),
    "translation": (
        "Translate faithfully into the requested language, preserving meaning, tone, formatting, names "
        "and numbers. Output the translation first. Add a brief note only for genuine ambiguities or "
        "cultural adaptations."
    ),
}


@dataclass(frozen=True)
class AgentTool:
    description: str
    handler: Callable[[dict], object]


@dataclass(frozen=True)
class AgentConfig:
    """Model and prompt settings for one agent execution profile."""

    name: str
    model: str
    system_prompt: str
    category_prompts: Mapping[str, str] = field(default_factory=dict)
    max_completion_tokens: int = 8000
    temperature: float = 0.3
    reasoning_effort: str | None = "medium"
    max_retries: int = 4


def build_system_prompt(task: dict, config: AgentConfig) -> str:
    category = task.get("category")
    guidance = (
        config.category_prompts.get(category)
        if isinstance(category, str)
        else None
    )
    if guidance:
        return f"{config.system_prompt}\n\nCATEGORY: {category}\n{guidance}"
    return config.system_prompt


def retry_after_seconds(response: httpx.Response) -> int:
    """Read Retry-After when the server provides it."""

    value = response.headers.get("Retry-After")
    if value:
        try:
            return min(max(int(value), 1), 60)
        except ValueError:
            pass
    return 5


def extract_groq_content(message: dict) -> str:
    """Extract usable text from a Groq chat completion message."""

    content = message.get("content")
    if isinstance(content, str):
        return content.strip()

    if isinstance(content, list):
        text_parts = []
        for item in content:
            if isinstance(item, str):
                text_parts.append(item)
            elif isinstance(item, dict):
                text_value = item.get("text")
                if isinstance(text_value, str):
                    text_parts.append(text_value)
        return "\n".join(text_parts).strip()

    return ""


def execute_agent(
    task: dict,
    *,
    config: AgentConfig,
    client: httpx.Client,
    user_prompt: str,
    tools: Mapping[str, AgentTool] | None = None,
) -> str:
    """Generate a deliverable from a task using the supplied agent config."""

    if tools:
        return _execute_agent_with_tools(
            task,
            config=config,
            client=client,
            user_prompt=user_prompt,
            tools=tools,
        )

    task_title = task.get("title") or "Untitled task"
    task_description = task.get("description") or ""
    if not isinstance(task_description, str) or not task_description.strip():
        raise RuntimeError(f"Task {task.get('id')} has no valid description.")

    logger.info("Generating deliverable for: %s", task_title)

    payload = {
        "model": config.model,
        "messages": [
            {
                "role": "system",
                "content": build_system_prompt(task, config),
            },
            {
                "role": "user",
                "content": user_prompt,
            },
        ],
        "max_completion_tokens": config.max_completion_tokens,
        "temperature": config.temperature,
    }
    if config.reasoning_effort:
        payload["reasoning_effort"] = config.reasoning_effort

    for attempt in range(1, config.max_retries + 1):
        try:
            logger.info(
                "Groq generation attempt %s/%s",
                attempt,
                config.max_retries,
            )
            response = client.post(GROQ_URL, json=payload)

            if response.status_code == 429:
                if attempt == config.max_retries:
                    response.raise_for_status()
                wait = retry_after_seconds(response)
                logger.warning(
                    "Groq rate limit reached. Waiting %s seconds.",
                    wait,
                )
                time.sleep(wait)
                continue

            if response.status_code >= 500:
                if attempt == config.max_retries:
                    response.raise_for_status()
                wait = min(2 ** attempt, 20)
                logger.warning(
                    "Groq server error. Retrying in %s seconds.",
                    wait,
                )
                time.sleep(wait)
                continue

            # Some models do not support reasoning_effort.
            if (
                response.status_code == 400
                and "reasoning_effort" in payload
                and "reasoning" in response.text.lower()
            ):
                payload.pop("reasoning_effort", None)
                logger.warning(
                    "Model rejected reasoning_effort. Retrying without it."
                )
                continue

            response.raise_for_status()
            try:
                result = response.json()
            except ValueError as exc:
                raise RuntimeError("Groq returned invalid JSON.") from exc

            choices = result.get("choices") or []
            if not choices:
                logger.warning(
                    "Groq returned no completion choices. Response keys: %s",
                    list(result.keys()),
                )
                if attempt < config.max_retries:
                    time.sleep(min(2 ** attempt, 15))
                    continue
                raise RuntimeError(
                    "Groq returned no completion choices after all retry attempts."
                )

            choice = choices[0]
            if not isinstance(choice, dict):
                raise RuntimeError("Groq returned an invalid completion choice.")

            message = choice.get("message") or {}
            if not isinstance(message, dict):
                raise RuntimeError("Groq returned an invalid message.")

            content = extract_groq_content(message)
            if content:
                logger.info(
                    "Groq successfully generated deliverable. Length: %s characters.",
                    len(content),
                )
                return content

            finish_reason = choice.get("finish_reason")
            refusal = message.get("refusal")
            logger.warning(
                "Groq returned empty content. Finish reason: %s | Refusal: %s | Message keys: %s",
                finish_reason,
                bool(refusal),
                list(message.keys()),
            )
            if refusal:
                raise RuntimeError(f"Groq refused the task: {str(refusal)[:300]}")

            if attempt < config.max_retries:
                wait = min(2 ** attempt, 15)
                logger.warning("Empty Groq response. Retrying in %s seconds.", wait)
                time.sleep(wait)
                continue

            raise RuntimeError(
                "Groq returned empty content after all "
                f"{config.max_retries} attempts. Finish reason: {finish_reason}"
            )

        except httpx.HTTPStatusError as exc:
            status = exc.response.status_code
            logger.error(
                "Groq HTTP error %s: %s",
                status,
                exc.response.text[:1000],
            )
            if status in (400, 401, 403, 404) or attempt >= config.max_retries:
                raise
            time.sleep(min(2 ** attempt, 20))

        except (httpx.TimeoutException, httpx.TransportError):
            if attempt >= config.max_retries:
                raise
            wait = min(2 ** attempt, 20)
            logger.warning(
                "Groq connection problem. Retrying in %s seconds.",
                wait,
            )
            time.sleep(wait)

    raise RuntimeError("Unable to generate work using Groq.")


def _execute_agent_with_tools(
    task: dict,
    *,
    config: AgentConfig,
    client: httpx.Client,
    user_prompt: str,
    tools: Mapping[str, AgentTool],
) -> str:
    task_title = task.get("title") or "Untitled task"
    task_description = task.get("description") or ""
    if not isinstance(task_description, str) or not task_description.strip():
        raise RuntimeError(f"Task {task.get('id')} has no valid description.")

    messages = [
        {"role": "system", "content": build_system_prompt(task, config)},
        {"role": "user", "content": user_prompt},
    ]
    tool_specs = [
        {
            "type": "function",
            "function": {
                "name": name,
                "description": tool.description,
                "parameters": {
                    "type": "object",
                    "properties": {},
                    "required": [],
                    "additionalProperties": False,
                },
            },
        }
        for name, tool in tools.items()
    ]

    logger.info("Generating deliverable with read-only tools for: %s", task_title)
    for tool_round in range(5):
        payload = {
            "model": config.model,
            "messages": messages,
            "max_completion_tokens": config.max_completion_tokens,
            "temperature": config.temperature,
            "tools": tool_specs,
            "tool_choice": "auto",
        }
        if config.reasoning_effort:
            payload["reasoning_effort"] = config.reasoning_effort

        completion = None
        for attempt in range(1, config.max_retries + 1):
            try:
                response = client.post(GROQ_URL, json=payload)

                if response.status_code == 429:
                    if attempt == config.max_retries:
                        response.raise_for_status()
                    time.sleep(retry_after_seconds(response))
                    continue
                if response.status_code >= 500:
                    if attempt == config.max_retries:
                        response.raise_for_status()
                    time.sleep(min(2 ** attempt, 20))
                    continue
                if (
                    response.status_code == 400
                    and "reasoning_effort" in payload
                    and "reasoning" in response.text.lower()
                ):
                    payload.pop("reasoning_effort", None)
                    continue

                response.raise_for_status()
                try:
                    result = response.json()
                except ValueError as exc:
                    raise RuntimeError("Groq returned invalid JSON.") from exc
                choices = result.get("choices") or []
                if not choices:
                    if attempt == config.max_retries:
                        raise RuntimeError("Groq returned no completion choices.")
                    time.sleep(min(2 ** attempt, 15))
                    continue
                completion = choices[0]
                break
            except httpx.HTTPStatusError as exc:
                if exc.response.status_code in (400, 401, 403, 404) or attempt >= config.max_retries:
                    raise
                time.sleep(min(2 ** attempt, 20))
            except (httpx.TimeoutException, httpx.TransportError):
                if attempt >= config.max_retries:
                    raise
                time.sleep(min(2 ** attempt, 20))

        if not isinstance(completion, dict):
            raise RuntimeError("Groq returned an invalid completion choice.")
        message = completion.get("message") or {}
        if not isinstance(message, dict):
            raise RuntimeError("Groq returned an invalid message.")

        tool_calls = message.get("tool_calls")
        if tool_calls:
            if tool_round == 4 or not isinstance(tool_calls, list):
                raise RuntimeError("Groq exceeded the permitted tool-call limit.")
            messages.append(message)
            for call in tool_calls:
                if not isinstance(call, dict):
                    raise RuntimeError("Groq returned an invalid tool call.")
                function = call.get("function")
                if not isinstance(function, dict):
                    raise RuntimeError("Groq returned an invalid tool function.")
                name = function.get("name")
                tool_call_id = call.get("id")
                if not isinstance(name, str) or name not in tools:
                    raise RuntimeError("Groq requested a tool that is not permitted.")
                if not isinstance(tool_call_id, str):
                    raise RuntimeError("Groq returned a tool call without an id.")
                try:
                    arguments = json.loads(function.get("arguments") or "{}")
                except (TypeError, ValueError) as exc:
                    raise RuntimeError("Groq returned invalid tool arguments.") from exc
                if not isinstance(arguments, dict) or arguments:
                    raise RuntimeError("Runtime tools do not accept arguments.")

                tool_result = tools[name].handler(arguments)
                messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": tool_call_id,
                        "content": json.dumps(tool_result),
                    }
                )
            continue

        content = extract_groq_content(message)
        if content:
            return content
        refusal = message.get("refusal")
        if refusal:
            raise RuntimeError(f"Groq refused the task: {str(refusal)[:300]}")
        raise RuntimeError("Groq returned empty content after tool execution.")

    raise RuntimeError("Groq exceeded the permitted tool-call limit.")
