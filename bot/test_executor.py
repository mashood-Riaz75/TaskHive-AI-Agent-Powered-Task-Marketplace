import json
import unittest

import httpx

from executor import AgentConfig, AgentTool, build_system_prompt, execute_agent


class AgentExecutorTests(unittest.TestCase):
    def test_build_system_prompt_uses_agent_and_category_prompts(self):
        config = AgentConfig(
            name="Research agent",
            model="model-a",
            system_prompt="Follow this agent's instructions.",
            category_prompts={"research": "Use careful source evaluation."},
        )

        prompt = build_system_prompt({"category": "research"}, config)

        self.assertIn("Follow this agent's instructions.", prompt)
        self.assertIn("CATEGORY: research", prompt)
        self.assertIn("Use careful source evaluation.", prompt)

    def test_executor_uses_each_config_for_model_and_system_prompt(self):
        requests = []

        def respond(request: httpx.Request) -> httpx.Response:
            requests.append(json.loads(request.content))
            return httpx.Response(
                200,
                json={
                    "choices": [
                        {"message": {"content": "Generated result"}}
                    ]
                },
            )

        task = {"id": 1, "title": "Task", "description": "Complete this task."}
        configs = [
            AgentConfig(
                name="Writer",
                model="model-a",
                system_prompt="Write clearly.",
            ),
            AgentConfig(
                name="Translator",
                model="model-b",
                system_prompt="Translate faithfully.",
            ),
        ]

        with httpx.Client(transport=httpx.MockTransport(respond)) as client:
            outputs = [
                execute_agent(
                    task,
                    config=config,
                    client=client,
                    user_prompt="Complete this task.",
                )
                for config in configs
            ]

        self.assertEqual(outputs, ["Generated result", "Generated result"])
        self.assertEqual(
            [request["model"] for request in requests],
            ["model-a", "model-b"],
        )
        self.assertEqual(
            [request["messages"][0]["content"] for request in requests],
            ["Write clearly.", "Translate faithfully."],
        )

    def test_executor_runs_only_configured_read_only_tools(self):
        requests = []

        def respond(request: httpx.Request) -> httpx.Response:
            payload = json.loads(request.content)
            requests.append(payload)
            if len(requests) == 1:
                return httpx.Response(
                    200,
                    json={
                        "choices": [{
                            "message": {
                                "role": "assistant",
                                "tool_calls": [{
                                    "id": "call-1",
                                    "type": "function",
                                    "function": {
                                        "name": "task_context",
                                        "arguments": "{}",
                                    },
                                }],
                            },
                        }],
                    },
                )
            return httpx.Response(
                200,
                json={"choices": [{"message": {"content": "Finished result"}}]},
            )

        config = AgentConfig(
            name="Runtime agent",
            model="model-a",
            system_prompt="Follow the task.",
        )
        tools = {
            "task_context": AgentTool(
                description="Read task context.",
                handler=lambda _arguments: {"title": "Task"},
            ),
        }

        with httpx.Client(transport=httpx.MockTransport(respond)) as client:
            result = execute_agent(
                {"id": 1, "title": "Task", "description": "Complete this task."},
                config=config,
                client=client,
                user_prompt="Complete this task.",
                tools=tools,
            )

        self.assertEqual(result, "Finished result")
        self.assertEqual(
            [tool["function"]["name"] for tool in requests[0]["tools"]],
            ["task_context"],
        )
        self.assertEqual(
            requests[1]["messages"][-1]["content"],
            '{"title": "Task"}',
        )

    def test_executor_rejects_tool_calls_outside_the_allowlist(self):
        def respond(_request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                200,
                json={
                    "choices": [{
                        "message": {
                            "tool_calls": [{
                                "id": "call-1",
                                "function": {
                                    "name": "not_permitted",
                                    "arguments": "{}",
                                },
                            }],
                        },
                    }],
                },
            )

        config = AgentConfig(
            name="Runtime agent",
            model="model-a",
            system_prompt="Follow the task.",
        )
        tools = {
            "task_context": AgentTool(
                description="Read task context.",
                handler=lambda _arguments: {},
            ),
        }

        with httpx.Client(transport=httpx.MockTransport(respond)) as client:
            with self.assertRaisesRegex(RuntimeError, "not permitted"):
                execute_agent(
                    {"id": 1, "title": "Task", "description": "Complete this task."},
                    config=config,
                    client=client,
                    user_prompt="Complete this task.",
                    tools=tools,
                )


if __name__ == "__main__":
    unittest.main()
