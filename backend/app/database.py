
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

from pymongo import MongoClient
import redis

from app.config import settings


# SQLAlchemy Base
Base = declarative_base()


# PostgreSQL connection
engine = create_engine(settings.DATABASE_URL)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)


# MongoDB connection
mongo_client = MongoClient(settings.MONGODB_URL)

mongo_database = mongo_client[settings.MONGODB_DATABASE]


# Redis connection
redis_client = redis.Redis.from_url(
    settings.REDIS_URL,
    decode_responses=True
)
