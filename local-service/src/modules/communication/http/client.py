"""
Remote Service HTTP 客户端
用于调用 Remote Service 的工具和 API
"""

from typing import Any, Dict, Optional

import httpx

from src.config import get_config
from src.logger import get_logger

logger = get_logger(__name__)
config = get_config()


class RemoteServiceClient:
    """Remote Service HTTP 客户端"""
    
    def __init__(self, base_url: Optional[str] = None):
        self.base_url = base_url or config.remote_service_url
        # 默认超时 30 秒，但 AST 上传需要更长时间
        self.client = httpx.AsyncClient(timeout=30.0)
        # AST 上传专用客户端（超时时间更长）
        self.ast_client = httpx.AsyncClient(timeout=300.0)  # 5 分钟
    
    async def call_tool(
        self,
        tool_name: str,
        parameters: Dict[str, Any],
        context: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        调用 Remote Service 的工具
        
        Args:
            tool_name: 工具名称
            parameters: 工具参数
            context: 执行上下文
            
        Returns:
            工具执行结果
        """
        try:
            url = f"{self.base_url}/tools/execute"
            payload = {
                "tool_name": tool_name,
                "parameters": parameters,
                "context": context or {},
            }
            
            logger.info("remote.client.tool_call", message="调用 Remote Service 工具", tool_name=tool_name, url=url)
            
            response = await self.client.post(url, json=payload)
            response.raise_for_status()
            
            result = response.json()
            logger.info("remote.client.tool_success", message="Remote Service 工具调用成功", tool_name=tool_name)
            return result
        
        except httpx.HTTPError as e:
            logger.error("remote.client.tool_error", message="Remote Service 工具调用失败", tool_name=tool_name, error=str(e))
            raise
        except Exception as e:
            logger.error("remote.client.tool_exception", message="Remote Service 工具调用异常", tool_name=tool_name, error=str(e), exc_info=True)
            raise
    
    async def health_check(self) -> Dict[str, Any]:
        """
        检查 Remote Service 健康状态
        
        Returns:
            健康状态信息
        """
        try:
            url = f"{self.base_url}/health"
            response = await self.client.get(url)
            response.raise_for_status()
            return response.json()
        except Exception as e:
            logger.error("remote.client.health_error", message="Remote Service 健康检查失败", error=str(e))
            raise
    
    async def list_ast_files(self, workspace_root: str) -> Dict[str, Any]:
        """
        查询图数据库中的文件列表（用于增量同步）
        
        Args:
            workspace_root: 工作区根目录
            
        Returns:
            文件列表结果
        """
        try:
            url = f"{self.base_url}/api/v1/ast/files"
            logger.info(
                "remote.client.list_ast_files.start",
                message="开始查询文件列表",
                workspace_root=workspace_root,
                url=url,
            )
            
            response = await self.client.get(url, params={
                "workspace_root": workspace_root,
            })
            response.raise_for_status()
            
            result = response.json()
            logger.info(
                "remote.client.list_ast_files.success",
                message="文件列表查询成功",
                workspace_root=workspace_root,
                file_count=result.get("file_count", 0),
            )
            return result
            
        except httpx.HTTPError as e:
            logger.error(
                "remote.client.list_ast_files.http_error",
                message="文件列表查询 HTTP 错误",
                workspace_root=workspace_root,
                error=str(e),
                status_code=getattr(e.response, 'status_code', None) if hasattr(e, 'response') else None,
            )
            raise
        except Exception as e:
            logger.error(
                "remote.client.list_ast_files.exception",
                message="文件列表查询异常",
                workspace_root=workspace_root,
                error=str(e),
                exc_info=True,
            )
            raise
    
    async def delete_ast_data(self, file_path: str, workspace_root: str) -> Dict[str, Any]:
        """
        删除文件的 AST 数据
        
        Args:
            file_path: 文件路径
            workspace_root: 工作区根目录
            
        Returns:
            删除结果
        """
        try:
            url = f"{self.base_url}/api/v1/ast/file"
            logger.info(
                "remote.client.delete_ast.start",
                message="开始删除文件 AST 数据",
                file_path=file_path,
                workspace_root=workspace_root,
                url=url,
            )
            
            response = await self.client.delete(url, params={
                "file_path": file_path,
                "workspace_root": workspace_root,
            })
            response.raise_for_status()
            
            result = response.json()
            logger.info(
                "remote.client.delete_ast.success",
                message="AST 数据删除成功",
                file_path=file_path,
                workspace_root=workspace_root,
                result=result,
            )
            return result
        
        except httpx.HTTPError as e:
            logger.error(
                "remote.client.delete_ast.http_error",
                message="AST 数据删除 HTTP 错误",
                file_path=file_path,
                workspace_root=workspace_root,
                error=str(e),
                status_code=getattr(e.response, 'status_code', None) if hasattr(e, 'response') else None,
            )
            raise
        except Exception as e:
            logger.error(
                "remote.client.delete_ast.exception",
                message="AST 数据删除异常",
                file_path=file_path,
                workspace_root=workspace_root,
                error=str(e),
                exc_info=True,
            )
            raise
    
    async def upload_ast_data(self, ast_data: Dict[str, Any], batch_size: int = 50) -> Dict[str, Any]:
        """
        上传 AST 数据到 Remote Service（支持批量上传）
        
        Args:
            ast_data: AST 数据字典
            batch_size: 每批上传的文件数量（默认 50）
            
        Returns:
            上传结果
        """
        try:
            url = f"{self.base_url}/api/v1/ast/upload"
            workspace_root = ast_data.get("workspace_root", "unknown")
            total_files = ast_data.get("total_files", 0)
            parsed_files = ast_data.get("parsed_files", 0)
            files = ast_data.get("files", [])
            
            logger.info(
                "remote.client.upload_ast.start",
                message="开始上传 AST 数据到 Remote Service",
                workspace_root=workspace_root,
                total_files=total_files,
                parsed_files=parsed_files,
                batch_size=batch_size,
                url=url,
            )
            
            # 如果文件数量较少，直接上传
            if len(files) <= batch_size:
                return await self._upload_ast_batch(url, ast_data, workspace_root, parsed_files)
            
            # 批量上传
            total_stored = 0
            total_batches = (len(files) + batch_size - 1) // batch_size
            
            for i in range(0, len(files), batch_size):
                batch_files = files[i:i + batch_size]
                batch_num = (i // batch_size) + 1
                
                batch_data = {
                    "workspace_root": workspace_root,
                    "total_files": len(files),
                    "parsed_files": len(batch_files),
                    "files": batch_files,
                }
                
                logger.info(
                    "remote.client.upload_ast.batch",
                    message=f"上传批次 {batch_num}/{total_batches}",
                    batch_num=batch_num,
                    total_batches=total_batches,
                    batch_size=len(batch_files),
                )
                
                try:
                    result = await self._upload_ast_batch(url, batch_data, workspace_root, len(batch_files))
                    stored_files = result.get("stored_files", 0)
                    total_stored += stored_files
                except httpx.ConnectError as e:
                    # 连接错误：可能是服务器不可用，跳过该批次并记录
                    logger.error(
                        "remote.client.upload_ast.batch_connect_error",
                        message=f"批次 {batch_num} 上传失败（连接错误），跳过该批次",
                        batch_num=batch_num,
                        error=str(e),
                        url=url,
                    )
                    # 继续处理下一批次，不中断整个上传过程
                    # 如果是连接错误，可能需要检查服务器状态
                except Exception as e:
                    logger.warning(
                        "remote.client.upload_ast.batch_error",
                        message=f"批次 {batch_num} 上传失败，继续下一批次",
                        batch_num=batch_num,
                        error=str(e),
                        error_type=type(e).__name__,
                    )
                    # 继续处理下一批次，不中断整个上传过程
            
            logger.info(
                "remote.client.upload_ast.success",
                message="AST 数据批量上传完成",
                workspace_root=workspace_root,
                parsed_files=parsed_files,
                stored_files=total_stored,
                total_batches=total_batches,
            )
            
            return {
                "stored_files": total_stored,
                "parsed_files": parsed_files,
                "total_batches": total_batches,
            }
        
        except Exception as e:
            logger.error(
                "remote.client.upload_ast.error",
                message="AST 数据上传异常",
                error=str(e),
                status_code=getattr(e.response, 'status_code', None) if hasattr(e, 'response') else None,
                workspace_root=ast_data.get("workspace_root", "unknown"),
                exc_info=True,
            )
            # 不抛出异常，避免中断其他上传任务
            return {"stored_files": 0, "error": str(e)}
    
    async def _upload_ast_batch(
        self, url: str, ast_data: Dict[str, Any], workspace_root: str, parsed_files: int
    ) -> Dict[str, Any]:
        """
        上传单个批次的 AST 数据
        
        Args:
            url: 上传 URL
            ast_data: AST 数据字典
            workspace_root: 工作区根目录
            parsed_files: 解析的文件数
            
        Returns:
            上传结果
        """
        max_retries = 3
        retry_delay = 2.0  # 秒
        
        for attempt in range(max_retries):
            try:
                # 使用 AST 专用客户端（更长超时时间）
                response = await self.ast_client.post(url, json=ast_data, timeout=300.0)
                response.raise_for_status()
                
                result = response.json()
                stored_files = result.get("stored_files", 0)
                
                if attempt > 0:
                    logger.info(
                        "remote.client.upload_ast.retry_success",
                        message=f"AST 数据上传重试成功（第 {attempt + 1} 次尝试）",
                        workspace_root=workspace_root,
                        parsed_files=parsed_files,
                        stored_files=stored_files,
                    )
                
                return result
            
            except httpx.ReadTimeout as e:
                if attempt < max_retries - 1:
                    wait_time = retry_delay * (attempt + 1)
                    logger.warning(
                        "remote.client.upload_ast.retry",
                        message=f"AST 数据上传超时，{wait_time} 秒后重试（第 {attempt + 1}/{max_retries} 次）",
                        workspace_root=workspace_root,
                        attempt=attempt + 1,
                        max_retries=max_retries,
                        error=str(e),
                    )
                    import asyncio
                    await asyncio.sleep(wait_time)
                else:
                    logger.error(
                        "remote.client.upload_ast.timeout",
                        message="AST 数据上传超时，已达到最大重试次数",
                        workspace_root=workspace_root,
                        max_retries=max_retries,
                        error=str(e),
                    )
                    raise
            
            except httpx.ConnectError as e:
                # 连接错误：可能是服务器不可用，需要更长的等待时间
                if attempt < max_retries - 1:
                    wait_time = retry_delay * (2 ** attempt)  # 指数退避：2, 4, 8 秒
                    logger.warning(
                        "remote.client.upload_ast.retry_connect",
                        message=f"AST 数据上传连接失败，{wait_time} 秒后重试（第 {attempt + 1}/{max_retries} 次）",
                        workspace_root=workspace_root,
                        attempt=attempt + 1,
                        max_retries=max_retries,
                        error=str(e),
                        url=url,
                    )
                    import asyncio
                    await asyncio.sleep(wait_time)
                else:
                    logger.error(
                        "remote.client.upload_ast.connect_error",
                        message="AST 数据上传连接失败，已达到最大重试次数（服务器可能不可用）",
                        workspace_root=workspace_root,
                        max_retries=max_retries,
                        error=str(e),
                        url=url,
                    )
                    raise
            
            except httpx.HTTPError as e:
                if attempt < max_retries - 1:
                    wait_time = retry_delay * (attempt + 1)
                    logger.warning(
                        "remote.client.upload_ast.retry",
                        message=f"AST 数据上传 HTTP 错误，{wait_time} 秒后重试（第 {attempt + 1}/{max_retries} 次）",
                        workspace_root=workspace_root,
                        attempt=attempt + 1,
                        max_retries=max_retries,
                        error=str(e),
                        status_code=getattr(e, 'response', {}).status_code if hasattr(e, 'response') and e.response else None,
                    )
                    import asyncio
                    await asyncio.sleep(wait_time)
                else:
                    logger.error(
                        "remote.client.upload_ast.http_error",
                        message="AST 数据上传 HTTP 错误，已达到最大重试次数",
                        workspace_root=workspace_root,
                        max_retries=max_retries,
                        error=str(e),
                        status_code=getattr(e, 'response', {}).status_code if hasattr(e, 'response') and e.response else None,
                    )
                    raise
            
            except Exception as e:
                logger.error(
                    "remote.client.upload_ast.exception",
                    message="AST 数据上传异常",
                    workspace_root=workspace_root,
                    error=str(e),
                    exc_info=True,
                )
                raise
    
    async def upload_project_info(self, project_info: Dict[str, Any]) -> Dict[str, Any]:
        """
        上传项目信息到 Remote Service
        
        Args:
            project_info: 项目信息字典
            
        Returns:
            上传结果
        """
        url = f"{self.base_url}/api/v1/project/info"
        project_id = project_info.get("project_id")
        workspace_root = project_info.get("workspace_root", "unknown")
        
        try:
            logger.info(
                "remote.client.upload_project",
                message="上传项目信息到 Remote Service",
                project_id=project_id,
                workspace_root=workspace_root,
                url=url,
            )
            
            response = await self.client.post(url, json=project_info)
            response.raise_for_status()
            
            result = response.json()
            logger.info(
                "remote.client.upload_project_success",
                message="项目信息上传成功",
                project_id=project_id,
                workspace_root=workspace_root,
            )
            return result
        
        except httpx.HTTPStatusError as e:
            # 获取响应体内容（如果可用）
            response_body = None
            try:
                if hasattr(e, 'response') and e.response is not None:
                    response_body = e.response.text
            except Exception:
                pass
            
            logger.error(
                "remote.client.upload_project_error",
                message="项目信息上传失败",
                error=str(e),
                status_code=e.response.status_code if hasattr(e, 'response') and e.response else None,
                response_body=response_body,
                project_id=project_id,
                workspace_root=workspace_root,
                url=url,
            )
            raise
        except httpx.HTTPError as e:
            logger.error(
                "remote.client.upload_project_error",
                message="项目信息上传 HTTP 错误",
                error=str(e),
                status_code=getattr(e.response, 'status_code', None) if hasattr(e, 'response') else None,
                project_id=project_id,
                workspace_root=workspace_root,
                url=url,
            )
            raise
        except Exception as e:
            logger.error(
                "remote.client.upload_project_exception",
                message="项目信息上传异常",
                error=str(e),
                project_id=project_id,
                workspace_root=workspace_root,
                url=url,
                exc_info=True,
            )
            raise
    
    async def close(self):
        """关闭客户端"""
        await self.client.aclose()


# 全局 Remote Service 客户端实例
_remote_client: Optional[RemoteServiceClient] = None


def get_remote_client() -> RemoteServiceClient:
    """获取 Remote Service 客户端（单例）"""
    global _remote_client
    if _remote_client is None:
        _remote_client = RemoteServiceClient()
    return _remote_client

