"""
项目概要分析服务
分析技术架构、技术选型、生成技术清单、提取第三方库列表
"""

from typing import Any, Dict, List, Optional

from backend.src.logger import get_logger
from storage.graph.src.modules.project_storage import ProjectStorage

logger = get_logger(__name__)


class ProjectAnalyzer:
    """项目概要分析器"""
    
    def __init__(self):
        """初始化项目分析器"""
        self.project_storage = ProjectStorage()
    
    async def analyze(self, project_id: str) -> Dict[str, Any]:
        """
        分析项目
        
        Args:
            project_id: 项目 ID
            
        Returns:
            分析结果
        """
        try:
            # 从图数据库获取项目信息
            project_info = await self.project_storage.get_project_info(project_id)
            if not project_info:
                raise ValueError(f"项目信息未找到: {project_id}")
            
            # 分析技术架构
            architecture = self._analyze_architecture(project_info)
            
            # 识别技术选型
            tech_selection = self._analyze_tech_selection(project_info)
            
            # 生成技术清单
            tech_list = self._generate_tech_list(project_info)
            
            # 提取第三方库列表
            third_party_libs = self._extract_third_party_libs(project_info)
            
            result = {
                "project_id": project_id,
                "architecture": architecture,
                "tech_selection": tech_selection,
                "tech_list": tech_list,
                "third_party_libs": third_party_libs,
            }
            
            logger.info("project.analyzer.completed", message="项目分析完成", project_id=project_id)
            return result
            
        except Exception as e:
            logger.error("project.analyzer.error", message=str(e), exc_info=True)
            raise
    
    def _analyze_architecture(self, project_info: Dict[str, Any]) -> Dict[str, Any]:
        """分析技术架构"""
        project_type = project_info.get("project_type")
        tech_stack = project_info.get("tech_stack", [])
        statistics = project_info.get("statistics", {})
        
        architecture = {
            "type": project_type or "unknown",
            "layers": [],
            "patterns": [],
        }
        
        # 根据技术栈推断架构模式
        if "React" in tech_stack or "Vue" in tech_stack or "Angular" in tech_stack:
            architecture["type"] = "frontend"
            architecture["patterns"].append("Component-based")
        elif "FastAPI" in tech_stack or "Flask" in tech_stack or "Django" in tech_stack:
            architecture["type"] = "backend"
            architecture["patterns"].append("RESTful API")
        elif "Next.js" in tech_stack:
            architecture["type"] = "fullstack"
            architecture["patterns"].append("SSR")
        
        # 分析架构层次
        if project_type == "python":
            architecture["layers"] = ["Application", "Service", "Data"]
        elif project_type in ["typescript", "javascript"]:
            architecture["layers"] = ["Presentation", "Business Logic", "Data Access"]
        
        return architecture
    
    def _analyze_tech_selection(self, project_info: Dict[str, Any]) -> Dict[str, Any]:
        """识别技术选型"""
        tech_stack = project_info.get("tech_stack", [])
        dependencies = project_info.get("dependencies", [])
        
        tech_selection = {
            "language": project_info.get("project_type"),
            "framework": None,
            "database": None,
            "build_tool": None,
            "test_framework": None,
        }
        
        # 识别框架
        frameworks = ["React", "Vue", "Angular", "FastAPI", "Flask", "Django", "Express", "Next.js"]
        for framework in frameworks:
            if framework in tech_stack:
                tech_selection["framework"] = framework
                break
        
        # 识别数据库（从依赖中）
        db_keywords = ["postgresql", "mysql", "mongodb", "redis", "sqlite", "sqlalchemy", "prisma"]
        for dep in dependencies:
            dep_lower = dep.lower()
            for keyword in db_keywords:
                if keyword in dep_lower:
                    tech_selection["database"] = dep
                    break
            if tech_selection["database"]:
                break
        
        # 识别构建工具
        build_tools = ["webpack", "vite", "rollup", "esbuild", "tsc"]
        for tool in build_tools:
            if tool in dependencies:
                tech_selection["build_tool"] = tool
                break
        
        # 识别测试框架
        test_frameworks = ["pytest", "jest", "mocha", "jasmine", "vitest"]
        for framework in test_frameworks:
            if framework in dependencies:
                tech_selection["test_framework"] = framework
                break
        
        return tech_selection
    
    def _generate_tech_list(self, project_info: Dict[str, Any]) -> List[Dict[str, str]]:
        """生成技术清单"""
        tech_stack = project_info.get("tech_stack", [])
        dependencies = project_info.get("dependencies", [])
        
        tech_list = []
        
        # 添加技术栈中的技术
        for tech in tech_stack:
            tech_list.append({
                "name": tech,
                "category": "framework" if tech in ["React", "Vue", "Angular", "FastAPI", "Flask", "Django"] else "tool",
                "source": "tech_stack",
            })
        
        # 添加重要的依赖
        important_deps = []
        for dep in dependencies[:50]:  # 限制数量
            # 过滤掉一些不重要的依赖
            if not any(skip in dep.lower() for skip in ["@types", "typescript", "eslint", "prettier"]):
                important_deps.append(dep)
        
        for dep in important_deps[:20]:  # 只取前20个
            tech_list.append({
                "name": dep,
                "category": "library",
                "source": "dependencies",
            })
        
        return tech_list
    
    def _extract_third_party_libs(self, project_info: Dict[str, Any]) -> List[str]:
        """提取第三方库列表"""
        dependencies = project_info.get("dependencies", [])
        
        # 过滤掉标准库和开发工具
        third_party = []
        exclude_keywords = [
            "@types", "typescript", "eslint", "prettier", "webpack", "vite",
            "rollup", "esbuild", "tsc", "babel", "jest", "mocha", "vitest",
        ]
        
        for dep in dependencies:
            dep_lower = dep.lower()
            if not any(keyword in dep_lower for keyword in exclude_keywords):
                third_party.append(dep)
        
        return third_party[:50]  # 限制数量

