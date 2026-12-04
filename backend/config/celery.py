
import os

from celery import Celery


os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("planora")

app.config_from_object("django.conf:settings", namespace="CELERY")

app.conf.update(
    broker_url=os.getenv(
        "REDIS_URL",
        "redis://127.0.0.1:6380/0",
    ),
    result_backend=os.getenv(
        "REDIS_URL",
        "redis://127.0.0.1:6380/0",
    ),
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
)

app.autodiscover_tasks()
