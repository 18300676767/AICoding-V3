"""
消息验证器
验证消息格式、内容和业务规则
"""

from typing import Any

from pydantic import ValidationError

from .models import ChatRequest, ErrorResponse, FileContext


class MessageValidator:
    """消息验证器"""

    @staticmethod
    def validate_chat_request(data: dict[str, Any]) -> tuple[ChatRequest | None, ErrorResponse | None]:
        """
        验证聊天请求

        Args:
            data: 请求数据字典

        Returns:
            (ChatRequest, None) 如果验证通过
            (None, ErrorResponse) 如果验证失败
        """
        try:
            request = ChatRequest(**data)
            return request, None
        except ValidationError as e:
            errors = []
            for error in e.errors():
                field = ".".join(str(loc) for loc in error["loc"])
                errors.append(f"{field}: {error['msg']}")
            return None, ErrorResponse(
                code="ValidationError",
                message="请求数据验证失败",
                details={"errors": errors},
            )
        except Exception as e:
            return None, ErrorResponse(
                code="InternalError",
                message=f"验证过程发生错误: {str(e)}",
            )

    @staticmethod
    def validate_file_context(data: dict[str, Any]) -> tuple[FileContext | None, ErrorResponse | None]:
        """
        验证文件上下文

        Args:
            data: 文件上下文数据字典

        Returns:
            (FileContext, None) 如果验证通过
            (None, ErrorResponse) 如果验证失败
        """
        try:
            file_context = FileContext(**data)
            return file_context, None
        except ValidationError as e:
            errors = []
            for error in e.errors():
                field = ".".join(str(loc) for loc in error["loc"])
                errors.append(f"{field}: {error['msg']}")
            return None, ErrorResponse(
                code="ValidationError",
                message="文件上下文验证失败",
                details={"errors": errors},
            )
        except Exception as e:
            return None, ErrorResponse(
                code="InternalError",
                message=f"验证过程发生错误: {str(e)}",
            )

    @staticmethod
    def validate_workspace_root(workspace_root: str | None) -> tuple[str | None, bool]:
        """
        验证工作区根目录

        Args:
            workspace_root: 工作区根目录路径

        Returns:
            (workspace_root, valid) 元组
        """
        if not workspace_root or not workspace_root.strip():
            return None, False

        # 基本路径验证
        if ".." in workspace_root:
            return None, False

        return workspace_root.strip(), True

    @staticmethod
    def validate_message_content(message: str) -> tuple[str | None, ErrorResponse | None]:
        """
        验证消息内容

        Args:
            message: 消息内容

        Returns:
            (message, None) 如果验证通过
            (None, ErrorResponse) 如果验证失败
        """
        if not message or not message.strip():
            return None, ErrorResponse(
                code="BadRequest",
                message="消息内容不能为空",
            )

        # 检查消息长度
        if len(message) > 100000:  # 100KB 限制
            return None, ErrorResponse(
                code="BadRequest",
                message="消息内容过长（超过 100KB）",
            )

        return message.strip(), None


# 便捷函数
def validate_chat_request(data: dict[str, Any]) -> tuple[ChatRequest | None, ErrorResponse | None]:
    """验证聊天请求（便捷函数）"""
    return MessageValidator.validate_chat_request(data)

