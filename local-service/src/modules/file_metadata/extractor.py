"""
文件元数据提取器
提取非代码文件（JSON、TXT、INI、CONF 等）的元数据
"""

import json
import configparser
from pathlib import Path
from typing import Any, Dict, Optional

from ...logger import get_logger

logger = get_logger(__name__)


class FileMetadataExtractor:
    """文件元数据提取器"""
    
    # 支持的非代码文件类型
    SUPPORTED_EXTENSIONS = {
        ".json": "json",
        ".txt": "text",
        ".ini": "ini",
        ".conf": "config",
        ".cfg": "config",
        ".yaml": "yaml",
        ".yml": "yaml",
        ".xml": "xml",
        ".properties": "properties",
        ".toml": "toml",
        ".env": "env",
        ".md": "markdown",
        ".markdown": "markdown",
    }
    
    @classmethod
    def is_supported(cls, file_path: Path) -> bool:
        """
        检查文件类型是否支持元数据提取
        
        Args:
            file_path: 文件路径
            
        Returns:
            是否支持
        """
        ext = file_path.suffix.lower()
        return ext in cls.SUPPORTED_EXTENSIONS
    
    @classmethod
    def extract_metadata(cls, file_path: Path) -> Optional[Dict[str, Any]]:
        """
        提取文件元数据
        
        Args:
            file_path: 文件路径
            
        Returns:
            文件元数据字典，如果提取失败返回 None
        """
        if not file_path.exists() or not file_path.is_file():
            return None
        
        ext = file_path.suffix.lower()
        file_type = cls.SUPPORTED_EXTENSIONS.get(ext)
        
        if not file_type:
            return None
        
        try:
            metadata = {
                "file_path": str(file_path),
                "file_type": file_type,
                "file_extension": ext,
                "file_size": file_path.stat().st_size,
            }
            
            # 根据文件类型提取特定元数据
            if file_type == "json":
                metadata.update(cls._extract_json_metadata(file_path))
            elif file_type == "ini":
                metadata.update(cls._extract_ini_metadata(file_path))
            elif file_type == "yaml":
                metadata.update(cls._extract_yaml_metadata(file_path))
            elif file_type == "xml":
                metadata.update(cls._extract_xml_metadata(file_path))
            elif file_type == "properties":
                metadata.update(cls._extract_properties_metadata(file_path))
            elif file_type in ["text", "markdown", "env"]:
                metadata.update(cls._extract_text_metadata(file_path))
            
            return metadata
            
        except Exception as e:
            logger.error(
                "file_metadata.extract.error",
                message="提取文件元数据失败",
                file_path=str(file_path),
                error=str(e),
                exc_info=True,
            )
            return None
    
    @classmethod
    def _extract_json_metadata(cls, file_path: Path) -> Dict[str, Any]:
        """提取 JSON 文件元数据"""
        try:
            with open(file_path, "r", encoding="utf-8") as f:
                content = f.read()
                data = json.loads(content)
            
            metadata = {
                "content_type": "json",
                "is_valid": True,
            }
            
            # 提取 JSON 结构信息
            if isinstance(data, dict):
                metadata["structure_type"] = "object"
                metadata["keys"] = list(data.keys())[:20]  # 最多记录20个键
                metadata["key_count"] = len(data.keys())
            elif isinstance(data, list):
                metadata["structure_type"] = "array"
                metadata["item_count"] = len(data)
                if data and isinstance(data[0], dict):
                    metadata["sample_keys"] = list(data[0].keys())[:10]
            else:
                metadata["structure_type"] = "primitive"
            
            return metadata
            
        except json.JSONDecodeError as e:
            return {
                "content_type": "json",
                "is_valid": False,
                "error": str(e),
            }
        except Exception as e:
            logger.warning("file_metadata.json.extract_error", message="JSON 元数据提取异常", file_path=str(file_path), error=str(e))
            return {"content_type": "json", "is_valid": False}
    
    @classmethod
    def _extract_ini_metadata(cls, file_path: Path) -> Dict[str, Any]:
        """提取 INI 文件元数据"""
        try:
            config = configparser.ConfigParser()
            config.read(file_path, encoding="utf-8")
            
            sections = list(config.sections())
            
            return {
                "content_type": "ini",
                "is_valid": True,
                "sections": sections[:20],  # 最多记录20个节
                "section_count": len(sections),
            }
            
        except Exception as e:
            logger.warning("file_metadata.ini.extract_error", message="INI 元数据提取异常", file_path=str(file_path), error=str(e))
            return {"content_type": "ini", "is_valid": False}
    
    @classmethod
    def _extract_yaml_metadata(cls, file_path: Path) -> Dict[str, Any]:
        """提取 YAML 文件元数据"""
        try:
            import yaml
            with open(file_path, "r", encoding="utf-8") as f:
                data = yaml.safe_load(f)
            
            metadata = {
                "content_type": "yaml",
                "is_valid": True,
            }
            
            if isinstance(data, dict):
                metadata["structure_type"] = "object"
                metadata["keys"] = list(data.keys())[:20]
                metadata["key_count"] = len(data.keys())
            elif isinstance(data, list):
                metadata["structure_type"] = "array"
                metadata["item_count"] = len(data)
            
            return metadata
            
        except ImportError:
            logger.warning("file_metadata.yaml.no_library", message="PyYAML 未安装，无法解析 YAML 文件", file_path=str(file_path))
            return {"content_type": "yaml", "is_valid": False, "error": "PyYAML not installed"}
        except Exception as e:
            logger.warning("file_metadata.yaml.extract_error", message="YAML 元数据提取异常", file_path=str(file_path), error=str(e))
            return {"content_type": "yaml", "is_valid": False}
    
    @classmethod
    def _extract_xml_metadata(cls, file_path: Path) -> Dict[str, Any]:
        """提取 XML 文件元数据"""
        try:
            import xml.etree.ElementTree as ET
            tree = ET.parse(file_path)
            root = tree.getroot()
            
            return {
                "content_type": "xml",
                "is_valid": True,
                "root_tag": root.tag,
            }
            
        except Exception as e:
            logger.warning("file_metadata.xml.extract_error", message="XML 元数据提取异常", file_path=str(file_path), error=str(e))
            return {"content_type": "xml", "is_valid": False}
    
    @classmethod
    def _extract_properties_metadata(cls, file_path: Path) -> Dict[str, Any]:
        """提取 Properties 文件元数据"""
        try:
            with open(file_path, "r", encoding="utf-8") as f:
                lines = f.readlines()
            
            # 统计非空行和键值对数量
            non_empty_lines = [line for line in lines if line.strip() and not line.strip().startswith("#")]
            
            return {
                "content_type": "properties",
                "is_valid": True,
                "line_count": len(lines),
                "property_count": len(non_empty_lines),
            }
            
        except Exception as e:
            logger.warning("file_metadata.properties.extract_error", message="Properties 元数据提取异常", file_path=str(file_path), error=str(e))
            return {"content_type": "properties", "is_valid": False}
    
    @classmethod
    def _extract_text_metadata(cls, file_path: Path) -> Dict[str, Any]:
        """提取文本文件元数据"""
        try:
            with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                lines = f.readlines()
            
            return {
                "content_type": "text",
                "line_count": len(lines),
                "char_count": sum(len(line) for line in lines),
            }
            
        except Exception as e:
            logger.warning("file_metadata.text.extract_error", message="文本文件元数据提取异常", file_path=str(file_path), error=str(e))
            return {"content_type": "text", "is_valid": False}

