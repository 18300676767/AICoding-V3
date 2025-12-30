@echo off
REM 启动 Neo4j 容器 (Windows)

docker run -d ^
  --name remote-service-neo4j ^
  -p 7474:7474 ^
  -p 7687:7687 ^
  -e NEO4J_AUTH=neo4j/password ^
  -e NEO4J_PLUGINS=["apoc"] ^
  -v neo4j_data:/data ^
  -v neo4j_logs:/logs ^
  neo4j:5.15

echo Neo4j started!
echo HTTP: http://localhost:7474
echo Bolt: bolt://localhost:7687
echo Username: neo4j
echo Password: password

pause

