⚙️ Configuración Multi-Nodo
Requisitos previos
Instala en cada máquina:

Node.js LTS 22

Docker Desktop

ngrok

Restaurar dependencias
powershell
cd proyecto\backend
npm install

cd ..\frontend-angular
npm.cmd install

Levantar los contenedores PostgreSQL

powershell

docker run -d --name pg_node1 -e POSTGRES_PASSWORD=postgres -p 5433:5432 postgres:14

docker run -d --name pg_node2 -e POSTGRES_PASSWORD=postgres -p 5434:5432 postgres:14
