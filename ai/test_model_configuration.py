import asyncio
import json
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from ai.processors import audio_processor
from ai.services import concept_service, quiz_service


class FakeCompletions:
    def __init__(self, payload):
        self.payload = payload
        self.last_kwargs = None

    async def create(self, **kwargs):
        self.last_kwargs = kwargs
        return SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(self.payload)))]
        )


class FakeAsyncOpenAI:
    payload = {}
    instances = []

    def __init__(self, **kwargs):
        self.kwargs = kwargs
        self.chat = SimpleNamespace(completions=FakeCompletions(self.payload))
        self.__class__.instances.append(self)


class FakeTranscriptions:
    def __init__(self):
        self.last_kwargs = None

    def create(self, **kwargs):
        self.last_kwargs = kwargs
        return SimpleNamespace(text="transcribed lecture")


class FakeOpenAI:
    instances = []

    def __init__(self, **kwargs):
        self.kwargs = kwargs
        self.audio = SimpleNamespace(transcriptions=FakeTranscriptions())
        self.__class__.instances.append(self)


def quiz_payload():
    return {
        "questions": [
            {
                "prompt": f"Question {index}",
                "options": [
                    {"optionId": "a", "text": "Correct"},
                    {"optionId": "b", "text": "Incorrect"},
                ],
                "correctOptionId": "a",
                "explanation": "The source supports this answer.",
                "topicIds": ["topic-1"],
                "sourceRefs": [{"sectionId": "s1", "quote": "Source text"}],
            }
            for index in range(10)
        ]
    }


class ModelConfigurationTests(unittest.TestCase):
    def setUp(self):
        concept_service.client = None
        quiz_service._client_instance = None
        audio_processor._client_instance = None
        FakeAsyncOpenAI.instances.clear()
        FakeOpenAI.instances.clear()

    def test_concept_default_and_schema_validation(self):
        FakeAsyncOpenAI.payload = {
            "language": "en",
            "plainText": "Lecture text",
            "sections": [{"sectionId": "s1", "title": "Intro", "text": "Lecture text"}],
            "warnings": [],
        }
        with patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"}, clear=False):
            os.environ.pop("OPENAI_CONCEPT_MODEL", None)
            os.environ.pop("OPENAI_BASE_URL", None)
            os.environ.pop("OPENAI_TIMEOUT_SECONDS", None)
            with patch.object(concept_service, "AsyncOpenAI", FakeAsyncOpenAI):
                result = asyncio.run(concept_service.extractConcepts([{"source": "page_1", "text": "Lecture text"}]))
        client = FakeAsyncOpenAI.instances[-1]
        self.assertEqual(client.kwargs["timeout"], 30.0)
        self.assertEqual(client.kwargs["max_retries"], 0)
        self.assertNotIn("base_url", client.kwargs)
        self.assertEqual(client.chat.completions.last_kwargs["model"], "gpt-4o-mini")
        self.assertEqual(result["sections"][0]["sectionId"], "s1")

    def test_concept_override_and_custom_base_url(self):
        FakeAsyncOpenAI.payload = {
            "language": "en",
            "plainText": "Lecture text",
            "sections": [{"sectionId": "s1", "title": "Intro", "text": "Lecture text"}],
            "warnings": [],
        }
        with patch.dict(
            os.environ,
            {
                "OPENAI_API_KEY": "test-key",
                "OPENAI_CONCEPT_MODEL": "custom-concept",
                "OPENAI_BASE_URL": "https://provider.example/v1",
            },
            clear=False,
        ):
            with patch.object(concept_service, "AsyncOpenAI", FakeAsyncOpenAI):
                asyncio.run(concept_service.extractConcepts([]))
        client = FakeAsyncOpenAI.instances[-1]
        self.assertEqual(client.kwargs["base_url"], "https://provider.example/v1")
        self.assertEqual(client.chat.completions.last_kwargs["model"], "custom-concept")

    def test_quiz_default_override_and_schema_validation(self):
        FakeAsyncOpenAI.payload = quiz_payload()
        with patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"}, clear=False):
            os.environ.pop("OPENAI_QUIZ_MODEL", None)
            os.environ.pop("OPENAI_BASE_URL", None)
            os.environ.pop("OPENAI_TIMEOUT_SECONDS", None)
            with patch.object(quiz_service, "AsyncOpenAI", FakeAsyncOpenAI):
                result = asyncio.run(quiz_service.generateQuiz({"sections": []}))
        self.assertEqual(len(result["questions"]), 10)
        self.assertEqual(FakeAsyncOpenAI.instances[-1].chat.completions.last_kwargs["model"], "gpt-4o-mini")

        quiz_service._client_instance = None
        FakeAsyncOpenAI.instances.clear()
        with patch.dict(
            os.environ,
            {"OPENAI_API_KEY": "test-key", "OPENAI_QUIZ_MODEL": "custom-quiz", "OPENAI_BASE_URL": "https://provider.example/v1"},
            clear=False,
        ):
            with patch.object(quiz_service, "AsyncOpenAI", FakeAsyncOpenAI):
                asyncio.run(quiz_service.generateQuiz({"sections": []}))
        client = FakeAsyncOpenAI.instances[-1]
        self.assertEqual(client.kwargs["base_url"], "https://provider.example/v1")
        self.assertEqual(client.chat.completions.last_kwargs["model"], "custom-quiz")

    def test_audio_default_override_and_custom_base_url(self):
        with patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"}, clear=False):
            os.environ.pop("OPENAI_AUDIO_MODEL", None)
            os.environ.pop("OPENAI_BASE_URL", None)
            os.environ.pop("OPENAI_TIMEOUT_SECONDS", None)
            with patch.object(audio_processor, "OpenAI", FakeOpenAI):
                result = audio_processor.transcribeAudio(b"audio", "lecture.wav")
        first = FakeOpenAI.instances[-1]
        self.assertEqual(first.audio.transcriptions.last_kwargs["model"], "whisper-1")
        self.assertEqual(result[0]["text"], "transcribed lecture")

        audio_processor._client_instance = None
        FakeOpenAI.instances.clear()
        with patch.dict(
            os.environ,
            {"OPENAI_API_KEY": "test-key", "OPENAI_AUDIO_MODEL": "custom-transcription", "OPENAI_BASE_URL": "https://provider.example/v1"},
            clear=False,
        ):
            with patch.object(audio_processor, "OpenAI", FakeOpenAI):
                audio_processor.transcribeAudio(b"audio", "lecture.wav")
        second = FakeOpenAI.instances[-1]
        self.assertEqual(second.kwargs["base_url"], "https://provider.example/v1")
        self.assertEqual(second.audio.transcriptions.last_kwargs["model"], "custom-transcription")


if __name__ == "__main__":
    unittest.main()
