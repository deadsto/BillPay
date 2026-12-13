
import asyncio
import aio_pika

from app.config import settings


async def check_rabbitmq():
    connection = None

    try:
        connection = await aio_pika.connect_robust(
            settings.RABBITMQ_URL
        )

        print("RabbitMQ: Connected successfully")

        channel = await connection.channel()
        print("RabbitMQ channel: Created successfully")

    except Exception as e:
        print("RabbitMQ: Connection failed")

    finally:
        if connection and not connection.is_closed:
            await connection.close()


if __name__ == "__main__":
    asyncio.run(check_rabbitmq())
