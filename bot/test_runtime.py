import unittest

from executor import build_system_prompt
from runtime import _agent_config, build_runtime_tools


class AgentRuntimeToolTests(unittest.TestCase):
    def test_agent_configuration_loads_model_instructions_and_category_prompt(self):
        config = _agent_config(
            {
                "id": 3,
                "name": "Review agent",
                "model": "provider/model-x",
                "custom_instructions": "Use concise findings.",
                "permitted_tools": [],
                "supported_categories": ["code-review"],
            }
        )

        prompt = build_system_prompt({"category": "code-review"}, config)

        self.assertEqual(config.model, "provider/model-x")
        self.assertIn("Use concise findings.", prompt)
        self.assertIn("CATEGORY: code-review", prompt)
        self.assertIn("List issues by severity", prompt)

    def test_only_permitted_tools_are_registered(self):
        task = {
            "id": 12,
            "title": "Review",
            "description": "Review the supplied code.",
            "category": "code-review",
            "budget_credits": 40,
        }

        tools = build_runtime_tools(["task_context"], task, None)

        self.assertEqual(set(tools), {"task_context"})
        self.assertEqual(
            tools["task_context"].handler({}),
            {
                "id": 12,
                "title": "Review",
                "description": "Review the supplied code.",
                "category": "code-review",
                "budget_credits": 40,
            },
        )

    def test_unknown_persisted_tool_fails_closed(self):
        with self.assertRaisesRegex(RuntimeError, "unknown runtime tools"):
            build_runtime_tools(["shell"], {}, None)


if __name__ == "__main__":
    unittest.main()
