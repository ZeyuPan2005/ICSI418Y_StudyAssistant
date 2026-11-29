from io import BytesIO
from openai import OpenAI

# !!!!!!!!!!!!!!!!!!!!!!!!!
# VERY IMPORTANT
# !!!!!!!!!!!!!!!!!!!!!!!!!
# testing/executing this code charges account 0.006 dollars per minute
# (half a dollar per 80 minute lecture)
# please be mindful of how often you are using this code. 


client = OpenAI()

def transcribeAudio(fileBytes, filename):
    audioFile = BytesIO(fileBytes)
    audioFile.name = filename
    transcript = client.audio.transcriptions.create(
        model = "whisper-1",
        file = audioFile
    )
    return [{
        "source": "audio_transcript",
        "text": transcript.text
    }]
