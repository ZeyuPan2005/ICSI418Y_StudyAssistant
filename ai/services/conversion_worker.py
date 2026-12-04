"""One bounded blocking job per process. Timeout does not release live work."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from threading import BoundedSemaphore


class ConversionBusy(RuntimeError):
    pass


class ConversionTimeout(TimeoutError):
    pass


class ConversionWorker:
    def __init__(self):
        self._gate = BoundedSemaphore(1)
        self._pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix='conversion')

    async def run(self, function, *args, timeout):
        if not self._gate.acquire(blocking=False):
            raise ConversionBusy('Conversion worker busy')
        try:
            future = self._pool.submit(function, *args)
        except BaseException:
            self._gate.release()
            raise
        future.add_done_callback(lambda _: self._gate.release())
        wrapped = asyncio.wrap_future(future)
        # Consume late exceptions even if the request has already timed out.
        wrapped.add_done_callback(lambda f: f.exception() if not f.cancelled() else None)
        try:
            return await asyncio.wait_for(asyncio.shield(wrapped), timeout)
        except asyncio.TimeoutError:
            raise ConversionTimeout('Conversion deadline exceeded') from None


worker = ConversionWorker()
