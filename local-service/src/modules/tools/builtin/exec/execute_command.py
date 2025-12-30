"""
执行命令工具
"""

from typing import Any, Dict, Optional

from ...types import ToolCategory, ToolContext, ToolDefinition, ToolResult, ToolArchitecture
from src.modules.executor.command_executor import CommandExecutor

from src.logger import get_logger

logger = get_logger(__name__)


async def execute_command_handler(parameters: Dict[str, Any], context: ToolContext) -> ToolResult:
    """
    执行命令处理函数
    
    Args:
        parameters: 工具参数
            - command: 命令字符串（必需）
            - cwd: 工作目录（可选）
            - timeout: 超时时间（秒，可选）
            - use_shell: 是否使用 shell（可选，默认 false）
            - env: 环境变量（可选，字典格式）
        context: 执行上下文
        
    Returns:
        工具执行结果
    """
    command = parameters.get("command")
    cwd = parameters.get("cwd")
    timeout = parameters.get("timeout")
    use_shell = parameters.get("use_shell", False)
    env = parameters.get("env")
    
    if not command:
        return ToolResult(success=False, error="缺少必需参数: command")
    
    try:
        executor = CommandExecutor()
        
        if use_shell:
            success, stdout, stderr, exit_code = await executor.execute_shell(
                command=command,
                cwd=cwd,
                timeout=timeout,
                env=env,
            )
        else:
            success, stdout, stderr, exit_code = await executor.execute(
                command=command,
                cwd=cwd,
                timeout=timeout,
                env=env,
            )
        
        if not success:
            return ToolResult(
                success=False,
                error=stdout or "命令执行失败",
                data={
                    "command": command,
                    "exit_code": exit_code,
                    "stdout": stdout,
                    "stderr": stderr,
                },
            )
        
        return ToolResult(
            success=True,
            data={
                "command": command,
                "exit_code": exit_code,
                "stdout": stdout,
                "stderr": stderr,
            },
        )
    except Exception as e:
        logger.error("tool.execute_command.error", message="执行命令失败", command=command, error=str(e), exc_info=True)
        return ToolResult(success=False, error=f"执行命令失败: {str(e)}")


# 工具定义
execute_command_tool = ToolDefinition(
    name="execute_command",
    description="执行系统命令",
    category=ToolCategory.EXECUTION,
    architecture=ToolArchitecture.LOCAL,
    parameters={
        "type": "object",
        "properties": {
            "command": {
                "type": "string",
                "description": "命令字符串",
            },
            "cwd": {
                "type": "string",
                "description": "工作目录（可选）",
            },
            "timeout": {
                "type": "integer",
                "description": "超时时间（秒，可选）",
            },
            "use_shell": {
                "type": "boolean",
                "description": "是否使用 shell（默认 false）",
                "default": False,
            },
            "env": {
                "type": "object",
                "description": "环境变量（可选，字典格式）",
            },
        },
        "required": ["command"],
    },
    handler=execute_command_handler,
)

