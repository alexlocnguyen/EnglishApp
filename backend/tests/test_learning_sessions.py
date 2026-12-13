from datetime import datetime, timezone
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import learning_api


def test_session_list_uses_batched_queries():
    calls = []

    class Cursor:
        def __init__(self, rows):
            self.rows = rows
        def fetchall(self):
            return self.rows

    class Connection:
        def execute(self, query, params):
            calls.append((query, params))
            if "FROM practice_sessions" in query:
                return Cursor([(1, "client-1", "Interview", datetime(2026, 11, 11, tzinfo=timezone.utc), 60, "Hello", "Good")])
            if "FROM practice_messages" in query:
                return Cursor([(1, 10, "user", "Hello", "Xin chào", "Nice", None, True),
                               (1, 11, "assistant", "Hi there", None, None, None, False)])
            if "FROM message_suggestions" in query:
                return Cursor([(10, "How are you?")])
            if "FROM session_feedback" in query:
                return Cursor([(1, "Grammar", "Good", "90")])
            raise AssertionError(query)

    result = learning_api.sessions((Connection(), 7, {}))

    assert len(calls) == 4
    assert result[0]["id"] == "client-1"
    assert result[0]["turns"] == [{
        "transcript": "Hello", "translation": "Xin chào", "feedback": "Nice",
        "pronunciationFeedback": None, "hasAudio": True,
        "suggestions": ["How are you?"], "reply": "Hi there",
    }]
    assert result[0]["feedback"] == [{"title": "Grammar", "detail": "Good", "score": "90"}]
