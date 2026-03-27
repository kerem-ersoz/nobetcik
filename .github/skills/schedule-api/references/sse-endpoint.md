# SSE Endpoint

Server-Sent Events endpoint for streaming solve progress to the frontend.

## FastAPI Endpoint

```python
import asyncio
import json
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from redis.asyncio import Redis as AsyncRedis

router = APIRouter()


@router.get("/api/v1/schedules/{schedule_id}/progress")
async def schedule_progress(
    schedule_id: str,
    user: CurrentUser,
    redis: AsyncRedis = Depends(get_async_redis),
):
    """
    SSE endpoint that streams solver progress events.

    Events:
    - {"stage": "solving"}       → Solver started
    - {"stage": "model_built"}   → Variables and constraints created
    - {"stage": "solved", "status": "OPTIMAL", "solve_time": 2.3}
    - {"stage": "complete"}      → Assignments saved, schedule ready
    - {"stage": "failed", "reason": "INFEASIBLE"}
    """

    async def event_generator():
        pubsub = redis.pubsub()
        channel = f"schedule_progress:{schedule_id}"
        await pubsub.subscribe(channel)

        try:
            # Send initial connection event
            yield f"data: {json.dumps({'stage': 'connected'})}\n\n"

            async for message in pubsub.listen():
                if message["type"] == "message":
                    data = message["data"]
                    if isinstance(data, bytes):
                        data = data.decode("utf-8")

                    yield f"data: {data}\n\n"

                    # Close stream when solve completes
                    parsed = json.loads(data)
                    if parsed.get("stage") in ("complete", "failed"):
                        break

        finally:
            await pubsub.unsubscribe(channel)
            await pubsub.close()

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",  # Disable nginx buffering
        },
    )
```

## Frontend Consumer

```typescript
function useScheduleProgress(scheduleId: string) {
  const [progress, setProgress] = useState<ProgressEvent | null>(null)

  useEffect(() => {
    const eventSource = new EventSource(
      `${API_URL}/api/v1/schedules/${scheduleId}/progress`
    )

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data)
      setProgress(data)

      if (data.stage === "complete" || data.stage === "failed") {
        eventSource.close()
      }
    }

    eventSource.onerror = () => {
      eventSource.close()
    }

    return () => eventSource.close()
  }, [scheduleId])

  return progress
}
```

## Notes

- SSE is simpler than WebSocket for unidirectional server-to-client streaming
- Redis Pub/Sub enables the SSE endpoint (FastAPI) to receive events from the Celery worker (separate process)
- The SSE endpoint authenticates the user but does not set RLS context (it only reads from Redis, not PostgreSQL)
- Timeout: if no events for 60s, send a keepalive comment `: keepalive\n\n` to prevent connection drops
