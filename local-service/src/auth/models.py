from flask import Flask
import jwt

# 定义JWT密钥
jwt_secret_key = 'your_jwt_secret_key'

class User:
    def __init__(self, id, username):
        self.id = id
        self.username = username