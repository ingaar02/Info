import oracledb
from app.config import Config


def get_connection():
    return oracledb.connect(
        user=Config.DB_USER, password=Config.DB_PASS, dsn=Config.DB_DSN
    )
