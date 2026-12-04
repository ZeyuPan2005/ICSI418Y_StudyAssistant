import unittest
from scripts.start_local import prepare

class StartupTests(unittest.TestCase):
    def setUp(self):
        self.ai={'OPENAI_API_KEY':'fake','AI_INTERNAL_SERVICE_KEY':'one'}
        self.server={'MONGO_URI':'fake','AI_INTERNAL_SERVICE_KEY':'one'}
    def test_shared_key_and_defaults(self):
        a,b=prepare({},self.ai,self.server)
        self.assertEqual(a['AI_INTERNAL_SERVICE_KEY'],b['AI_INTERNAL_SERVICE_KEY'])
        self.assertEqual(a['AUDIO_TRANSCRIPTION_PROVIDER'],'local')
    def test_mismatch_and_explicit_override(self):
        with self.assertRaises(ValueError): prepare({},self.ai,{**self.server,'AI_INTERNAL_SERVICE_KEY':'two'})
        a,b=prepare({'AI_INTERNAL_SERVICE_KEY':'three'},self.ai,self.server)
        self.assertEqual(a['AI_INTERNAL_SERVICE_KEY'],b['AI_INTERNAL_SERVICE_KEY'])
        self.assertEqual(a['AI_INTERNAL_SERVICE_KEY'],'three')
    def test_missing_credentials(self):
        for ai,server in [({},self.server),(self.ai,{})]:
            with self.assertRaises(ValueError): prepare({},ai,server)
    def test_bad_timeout_or_origin(self):
        for server in [{**self.server,'AI_INTERNAL_TIMEOUT_MS':'180000'},{**self.server,'ADMIN_PUBLIC_ORIGIN':'http://other:5175'},{**self.server,'MATERIAL_PROCESSING_LEASE_MS':'190000'}]:
            with self.assertRaises(ValueError): prepare({},self.ai,server)
