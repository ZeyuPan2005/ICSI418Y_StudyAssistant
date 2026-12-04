"""Private HTTP handler tests, no provider invocation."""
import io
import json
import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch


class ConversionHTTPTests(unittest.IsolatedAsyncioTestCase):
    async def test_metadata_mime_bounds_and_structured_errors(self):
        from fastapi import UploadFile
        from starlette.datastructures import Headers
        from ai.routes import conversion as route
        from ai.services.conversion_worker import ConversionBusy, ConversionTimeout
        from ai.processors.media_processor import MediaUnavailable
        request=SimpleNamespace(headers={'X-Request-Id':'test'})
        metadata={'materialId':'m','filename':'lecture.mp4','mimeType':'video/mp4'}
        payload={'language':'en','plainText':'notes','sections':[{'sectionId':'s1','title':'T','text':'notes'}],'warnings':[], 'transcript':{'text':'raw','segments':[]}}
        async def call(meta=metadata, mime='video/mp4', data=b'x'):
            file=UploadFile(io.BytesIO(data),filename='lecture.mp4',headers=Headers({'content-type':mime}))
            result=await route.convert(request,file,json.dumps(meta))
            self.assertTrue(file.file.closed)
            return result
        with patch.object(route,'convertMaterial',AsyncMock(return_value=payload)) as converter:
            self.assertEqual((await call())['data'],{**payload,'materialId':'m'})
            converter.assert_awaited_once_with(b'x','lecture.mp4','video/mp4')
            for meta,mime,data,status,code in [({**metadata,'filename':'other.mp4'},'video/mp4',b'x',400,'AI_INVALID_INPUT'),({**metadata,'mimeType':'audio/wav'},'audio/wav',b'x',415,'UNSUPPORTED_FILE_TYPE'),(metadata,'video/mp4',b'',400,'AI_INVALID_INPUT')]:
                response=await call(meta,mime,data);self.assertEqual(response.status_code,status);self.assertEqual(json.loads(response.body)['error']['code'],code)
            with patch.dict(os.environ,{'AI_MAX_FILE_BYTES':'2'}):
                response=await call(data=b'abc');self.assertEqual(response.status_code,413)
            self.assertEqual(converter.await_count,1)
        for exc,status,code in [(ConversionBusy(),503,'AI_BUSY'),(ConversionTimeout(),504,'AI_SERVICE_TIMEOUT'),(MediaUnavailable(),503,'AI_PROVIDER_UNAVAILABLE'),(ValueError('private'),422,'AI_CONVERSION_INVALID'),(RuntimeError('private'),503,'AI_SERVICE_ERROR')]:
            with patch.object(route,'convertMaterial',AsyncMock(side_effect=exc)):
                response=await call();self.assertEqual(response.status_code,status);self.assertEqual(json.loads(response.body)['error']['code'],code);self.assertNotIn(b'private',response.body)
