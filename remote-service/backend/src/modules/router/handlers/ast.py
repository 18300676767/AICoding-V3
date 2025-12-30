"""
AST 数据处理
接收和存储 AST 数据到图数据库
"""

from typing import Any, Dict, List, Optional

from fastapi import HTTPException, Request
from pydantic import BaseModel, Field

from backend.src.config import get_config
from backend.src.logger import get_logger
from storage.graph.src.modules.ast_storage import ASTStorage
from storage.graph.src.modules.vector_index import get_vector_index

logger = get_logger(__name__)
config = get_config()

# 全局 AST 存储实例
_ast_storage: Optional[ASTStorage] = None


def get_ast_storage() -> ASTStorage:
    """获取 AST 存储实例（单例）"""
    global _ast_storage
    if _ast_storage is None:
        _ast_storage = ASTStorage()
    return _ast_storage


class ASTUploadRequest(BaseModel):
    """AST 上传请求"""
    workspace_root: str = Field(..., description="工作区根目录")
    total_files: int = Field(..., description="总文件数")
    parsed_files: int = Field(..., description="已解析文件数")
    files: List[Dict[str, Any]] = Field(default_factory=list, description="解析结果列表")


class ASTUploadResponse(BaseModel):
    """AST 上传响应"""
    workspace_root: str
    status: str
    message: str
    stored_files: int


async def handle_ast_list_files(request: Request, workspace_root: str) -> Dict[str, Any]:
    """
    列出工作区中所有文件的路径（用于同步）
    
    Args:
        request: FastAPI 请求对象
        workspace_root: 工作区根目录
        
    Returns:
        文件列表响应
    """
    try:
        logger.info(
            "ast.list_files.received",
            message="收到文件列表查询请求",
            workspace_root=workspace_root,
        )
        
        # 查询文件列表
        from backend.src.modules.context.ast_query_executor import ASTQueryExecutor
        executor = ASTQueryExecutor()
        files = await executor.list_workspace_files(workspace_root)
        
        logger.info(
            "ast.list_files.completed",
            message="文件列表查询完成",
            workspace_root=workspace_root,
            file_count=len(files),
        )
        
        return {
            "workspace_root": workspace_root,
            "status": "success",
            "file_count": len(files),
            "files": list(files),
        }
    
    except Exception as e:
        logger.error("ast.list_files.error", message=str(e), exc_info=True)
        raise HTTPException(status_code=500, detail=f"查询文件列表失败: {str(e)}")


async def handle_ast_delete(request: Request, file_path: str, workspace_root: str) -> Dict[str, Any]:
    """
    处理 AST 数据删除
    
    Args:
        request: FastAPI 请求对象
        file_path: 文件路径
        workspace_root: 工作区根目录
        
    Returns:
        删除响应
    """
    try:
        logger.info(
            "ast.delete.received",
            message="收到 AST 删除请求",
            file_path=file_path,
            workspace_root=workspace_root,
        )
        
        # 删除 AST 数据
        ast_storage = get_ast_storage()
        success = await ast_storage.delete_file_ast(file_path, workspace_root)
        
        if not success:
            raise HTTPException(status_code=500, detail="AST 数据删除失败")
        
        logger.info(
            "ast.delete.completed",
            message="AST 数据已删除",
            file_path=file_path,
            workspace_root=workspace_root,
            success=success,
        )
        
        return {
            "file_path": file_path,
            "workspace_root": workspace_root,
            "status": "success",
            "message": "AST 数据已删除",
        }
    
    except Exception as e:
        logger.error("ast.delete.error", message=str(e), exc_info=True)
        raise HTTPException(status_code=500, detail=f"处理 AST 删除失败: {str(e)}")


async def handle_ast_upload(request: Request, ast_data: ASTUploadRequest) -> ASTUploadResponse:
    """
    处理 AST 数据上传
    
    Args:
        request: FastAPI 请求对象
        ast_data: AST 数据
        
    Returns:
        AST 上传响应
    """
    try:
        logger.info(
            "ast.upload.received",
            message="收到 AST 数据上传请求",
            workspace_root=ast_data.workspace_root,
            total_files=ast_data.total_files,
            parsed_files=ast_data.parsed_files,
            file_count=len(ast_data.files),
        )
        
        # 记录文件列表（前10个）
        if ast_data.files:
            file_paths = [f.get("file_path", "unknown") for f in ast_data.files[:10]]
            logger.debug("ast.upload.files", message="上传的文件列表", files=file_paths, total=len(ast_data.files))
        
        # 存储 AST 数据到图数据库
        logger.debug("ast.upload.storing", message="开始存储 AST 数据到图数据库", workspace_root=ast_data.workspace_root)
        ast_storage = get_ast_storage()
        stored_count = await ast_storage.store_ast_data(ast_data.model_dump())
        
        logger.info(
            "ast.upload.completed",
            message="AST 数据已存储",
            workspace_root=ast_data.workspace_root,
            total_files=ast_data.total_files,
            parsed_files=ast_data.parsed_files,
            stored_files=stored_count,
            success_rate=f"{stored_count / ast_data.parsed_files * 100:.1f}%" if ast_data.parsed_files > 0 else "0%",
        )
        
        return ASTUploadResponse(
            workspace_root=ast_data.workspace_root,
            status="success",
            message=f"AST 数据已接收并存储，共 {stored_count} 个文件",
            stored_files=stored_count,
        )
    
    except Exception as e:
        logger.error(
            "ast.upload.error",
            message="AST 数据上传处理失败",
            workspace_root=ast_data.workspace_root,
            error=str(e),
            exc_info=True,
        )
        raise HTTPException(status_code=500, detail=f"处理 AST 数据失败: {str(e)}")


async def handle_vector_index_init(request: Request) -> Dict[str, Any]:
    """
    初始化向量索引端点处理函数
    
    Args:
        request: FastAPI 请求对象
        
    Returns:
        初始化结果
    """
    try:
        logger.info("vector_index.init.api.start", message="收到向量索引初始化请求")
        
        vector_index = get_vector_index()
        results = await vector_index.create_indexes()
        
        success_count = sum(1 for success in results.values() if success)
        total_count = len(results)
        
        logger.info(
            "vector_index.init.api.completed",
            message="向量索引初始化完成",
            success_count=success_count,
            total_count=total_count,
            results=results,
        )
        
        return {
            "status": "success" if success_count == total_count else "partial",
            "message": f"向量索引初始化完成：{success_count}/{total_count} 成功",
            "results": results,
            "success_count": success_count,
            "total_count": total_count,
        }
    except Exception as e:
        logger.error(
            "vector_index.init.api.error",
            message=f"初始化向量索引失败: {str(e)}",
            exc_info=True,
        )
        raise HTTPException(status_code=500, detail=f"初始化向量索引失败: {str(e)}")

