"""
命令执行器
支持异步命令执行、超时控制、安全验证
"""

import asyncio
import shlex
from pathlib import Path
from typing import Dict, Optional, Tuple

from ...config import get_config
from ...logger import get_logger

logger = get_logger(__name__)
config = get_config()


class CommandExecutor:
    """命令执行器"""
    
    def __init__(self, workspace_root: Optional[Path] = None):
        self.workspace_root = workspace_root or config.get_workspace_root()
    
    def _validate_command(self, command: str) -> Tuple[bool, Optional[str]]:
        """
        验证命令安全性
        
        Args:
            command: 命令字符串
            
        Returns:
            (是否安全, 错误信息)
        """
        # 禁止的危险命令
        dangerous_commands = [
            "rm -rf",
            "del /f /s /q",
            "format",
            "mkfs",
            "dd if=",
            "shutdown",
            "reboot",
        ]
        
        command_lower = command.lower()
        for dangerous in dangerous_commands:
            if dangerous in command_lower:
                return False, f"禁止执行危险命令: {dangerous}"
        
        return True, None
    
    async def execute(
        self,
        command: str,
        cwd: Optional[str] = None,
        timeout: Optional[int] = None,
        env: Optional[Dict[str, str]] = None,
    ) -> Tuple[bool, Optional[str], Optional[str], Optional[int]]:
        """
        执行命令
        
        Args:
            command: 命令字符串
            cwd: 工作目录（可选，默认工作区根目录）
            timeout: 超时时间（秒，可选，默认配置值）
            env: 环境变量（可选）
            
        Returns:
            (是否成功, 标准输出或错误信息, 标准错误, 退出码)
        """
        try:
            # 验证命令
            valid, error = self._validate_command(command)
            if not valid:
                logger.warning("executor.command.invalid", message="命令验证失败", command=command, error=error)
                return False, error, None, None
            
            # 解析命令
            try:
                parts = shlex.split(command)
            except ValueError as e:
                return False, f"命令解析失败: {str(e)}", None, None
            
            if not parts:
                return False, "命令为空", None, None
            
            # 确定工作目录
            work_dir = self.workspace_root
            if cwd:
                cwd_path = Path(cwd)
                if not cwd_path.is_absolute():
                    cwd_path = self.workspace_root / cwd_path
                work_dir = cwd_path.resolve()
            
            # 超时设置
            timeout_seconds = timeout or config.max_command_timeout
            
            # 执行命令
            logger.info("executor.command.executing", message="执行命令", command=command, cwd=str(work_dir), timeout=timeout_seconds)
            
            process = await asyncio.create_subprocess_exec(
                *parts,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                cwd=str(work_dir),
                env=env,
            )
            
            try:
                stdout, stderr = await asyncio.wait_for(
                    process.communicate(),
                    timeout=timeout_seconds,
                )
            except asyncio.TimeoutError:
                process.kill()
                await process.wait()
                logger.error("executor.command.timeout", message="命令执行超时", command=command, timeout=timeout_seconds)
                return False, f"命令执行超时（{timeout_seconds}秒）", None, None
            
            # 解码输出
            stdout_text = stdout.decode("utf-8", errors="replace") if stdout else ""
            stderr_text = stderr.decode("utf-8", errors="replace") if stderr else ""
            exit_code = process.returncode
            
            if exit_code == 0:
                logger.info("executor.command.success", message="命令执行成功", command=command, exit_code=exit_code)
            else:
                logger.warning("executor.command.failed", message="命令执行失败", command=command, exit_code=exit_code, stderr=stderr_text)
            
            return exit_code == 0, stdout_text, stderr_text, exit_code
        
        except Exception as e:
            logger.error("executor.command.error", message="命令执行异常", command=command, error=str(e), exc_info=True)
            return False, f"命令执行异常: {str(e)}", None, None
    
    async def execute_shell(
        self,
        command: str,
        cwd: Optional[str] = None,
        timeout: Optional[int] = None,
        env: Optional[Dict[str, str]] = None,
    ) -> Tuple[bool, Optional[str], Optional[str], Optional[int]]:
        """
        在 shell 中执行命令（支持管道、重定向等）
        
        Args:
            command: 命令字符串
            cwd: 工作目录
            timeout: 超时时间
            env: 环境变量
            
        Returns:
            (是否成功, 标准输出或错误信息, 标准错误, 退出码)
        """
        try:
            # 验证命令
            valid, error = self._validate_command(command)
            if not valid:
                return False, error, None, None
            
            # 确定工作目录
            work_dir = self.workspace_root
            if cwd:
                cwd_path = Path(cwd)
                if not cwd_path.is_absolute():
                    cwd_path = self.workspace_root / cwd_path
                work_dir = cwd_path.resolve()
            
            # 超时设置
            timeout_seconds = timeout or config.max_command_timeout
            
            # 执行命令（使用 shell）
            logger.info("executor.command.shell_executing", message="在 shell 中执行命令", command=command, cwd=str(work_dir), timeout=timeout_seconds)
            
            import sys
            if sys.platform == "win32":
                # Windows 使用 cmd
                process = await asyncio.create_subprocess_shell(
                    command,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                    cwd=str(work_dir),
                    env=env,
                    shell=True,
                )
            else:
                # Unix 使用 sh
                process = await asyncio.create_subprocess_shell(
                    command,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                    cwd=str(work_dir),
                    env=env,
                    shell=True,
                )
            
            try:
                stdout, stderr = await asyncio.wait_for(
                    process.communicate(),
                    timeout=timeout_seconds,
                )
            except asyncio.TimeoutError:
                process.kill()
                await process.wait()
                logger.error("executor.command.shell_timeout", message="命令执行超时", command=command, timeout=timeout_seconds)
                return False, f"命令执行超时（{timeout_seconds}秒）", None, None
            
            # 解码输出
            stdout_text = stdout.decode("utf-8", errors="replace") if stdout else ""
            stderr_text = stderr.decode("utf-8", errors="replace") if stderr else ""
            exit_code = process.returncode
            
            if exit_code == 0:
                logger.info("executor.command.shell_success", message="命令执行成功", command=command, exit_code=exit_code)
            else:
                logger.warning("executor.command.shell_failed", message="命令执行失败", command=command, exit_code=exit_code, stderr=stderr_text)
            
            return exit_code == 0, stdout_text, stderr_text, exit_code
        
        except Exception as e:
            logger.error("executor.command.shell_error", message="命令执行异常", command=command, error=str(e), exc_info=True)
            return False, f"命令执行异常: {str(e)}", None, None

