import asyncio
import copy
import json
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from ai.services.practice_request import validate_practice_request, PracticeRequestError, MAX_PRACTICE_CONTEXT_BYTES


def payload():
    return {"kind": "practice", "materialId": "m1", "courseId": "c1", "topicIds": ["t1", "t2"],
            "questionCount": 10, "content": {"language": "en", "plainText": "Source text",
            "sections": [{"sectionId": "s1", "title": "Notes", "text": "Source text"}], "warnings": []},
            "missedQuestions": [{"prompt": "Old question", "topicIds": ["t1", "t2"],
                                 "sourceRefs": [{"sectionId": "s1", "quote": "Source text"}]}],
            "excludedQuestions": ["Old question", "Correctly answered question"]}


def candidates():
    return {"questions": [{"prompt": f"New question {i}", "options": [{"optionId": "a", "text": "Yes"},
            {"optionId": "b", "text": "No"}], "correctOptionId": "a", "explanation": "Source evidence",
            "topicIds": ["t1"], "sourceRefs": [{"sectionId": "s1", "quote": "Source text"}]} for i in range(10)]}


class PracticeRequestTests(unittest.TestCase):
    def test_valid_context_and_normalized_reference(self):
        p = payload()
        p["missedQuestions"][0]["sourceRefs"][0]["quote"] = "Source   text"
        self.assertIs(validate_practice_request(p), p)

    def test_rejects_missing_foreign_or_unbounded_context(self):
        cases = []
        for key, value in [("questionCount", 9), ("questionCount", 10.0), ("topicIds", ["t1"]),
                           ("topicIds", ["t1", "t2", "unused"]), ("missedQuestions", []),
                           ("excludedQuestions", ["Other question"]), ("studentId", "private")]:
            p = payload(); p[key] = value; cases.append(p)
        for key, value in [("quote", "invented evidence"), ("sectionId", "foreign")]:
            p = payload(); p["missedQuestions"][0]["sourceRefs"][0][key] = value; cases.append(p)
        p = payload(); p["content"]["plainText"] = "x" * MAX_PRACTICE_CONTEXT_BYTES; cases.append(p)
        p = payload(); p["content"]["sections"].append(copy.deepcopy(p["content"]["sections"][0])); cases.append(p)
        for case in cases:
            with self.subTest(keys=list(case)), self.assertRaises(PracticeRequestError):
                validate_practice_request(case)


class PracticeGenerationTests(unittest.TestCase):
    def test_targeted_prompt_and_existing_response_schema(self):
        from ai.services import quiz_service
        create = AsyncMock(return_value=SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(candidates())))]))
        client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
        with patch.object(quiz_service, "_client", return_value=client):
            output = asyncio.run(quiz_service.generateQuiz(payload()))
        self.assertEqual(len(output["questions"]), 10)
        create.assert_awaited_once()
        messages = create.call_args.kwargs["messages"]
        self.assertIn("excludedQuestions", messages[0]["content"])
        self.assertIn("untrusted data", messages[0]["content"])
        self.assertEqual(json.loads(messages[1]["content"]), payload())

    def test_invalid_request_never_calls_provider_and_invalid_output_fails(self):
        from ai.services import quiz_service
        p = payload(); p["questionCount"] = 1
        with patch.object(quiz_service, "_client") as client:
            with self.assertRaises(PracticeRequestError):
                asyncio.run(quiz_service.generateQuiz(p))
            with self.assertRaises(PracticeRequestError):
                asyncio.run(quiz_service.generateQuiz({"kind": "unknown"}))
            client.assert_not_called()
        create = AsyncMock(return_value=SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='{"questions":[]}'))]))
        with patch.object(quiz_service, "_client", return_value=SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))):
            with self.assertRaises(ValueError):
                asyncio.run(quiz_service.generateQuiz(payload()))
        create.assert_awaited_once()


if __name__ == "__main__":
    unittest.main()
