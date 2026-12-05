# Planora — Project Management SaaS

**Plan better. Work smarter. Achieve more.**

Planora is a full-stack, multi-tenant project management SaaS designed to help teams organize their work, manage projects, collaborate with teammates, and control access through flexible organization-level permissions.

Unlike a basic task management application, Planora is built around organizations and team collaboration. Users can create and manage multiple organizations, invite teammates, assign roles, control membership, and organize projects within separate workspaces.

🌐 **Live Demo:** https://planora-wheat-eight.vercel.app/

💻 **GitHub Repository:** https://github.com/vedicopthegreat-sudo/planora-project-management-saas

---

## ✨ Key Features

### 1. Advanced Organization Management

Organization management is one of Planora's core capabilities.

Planora supports multiple organizations under a single user account, allowing users to work with different teams, companies, clients, or projects without mixing their workspaces.

**Organization features include:**

- Create multiple organizations.
- View and switch between organizations.
- Update organization information.
- Delete organizations.
- Automatically assign organization ownership to the creator.
- Manage organization members.
- Assign and update member roles.
- Remove members from organizations.
- Transfer organization ownership.
- Invite new members through email invitations.
- View pending invitations.
- Cancel invitations.
- Accept or decline invitations.
- Maintain organization-level membership and permissions.

### 2. Role-Based Access Control (RBAC)

Planora uses organization-level roles to establish clear responsibilities and permissions.

| Role | Responsibilities |
|---|---|
| Owner | Full organization control, membership administration, ownership transfer, and organization management |
| Admin | Manage organization members and administrative operations |
| Member | Participate in assigned projects and collaborate with the team |

Permissions are enforced on the backend, rather than relying only on frontend visibility.

This helps prevent unauthorized access to organization and project resources.

### 3. Multi-Tenant Architecture

Each organization operates as an independent workspace.

This architecture supports:

- Separation of organization data.
- Organization-specific memberships.
- Controlled project visibility.
- Role-based access to resources.
- Multiple workspaces for the same user.
- Better scalability as organizations and teams grow.

The goal is to make Planora suitable for individuals managing multiple teams as well as businesses managing multiple departments or client workspaces.

### 4. Project Management

Planora provides project-level organization and management.

Core project capabilities include:

- Create and manage projects.
- Organize projects within organizations.
- Assign project members.
- Manage project status and priority.
- Set project deadlines.
- Track project progress.
- Control access to projects through membership and organization roles.

**Project statuses:**
- Planning
- Active
- On Hold
- Completed
- Cancelled

**Priority levels:**
- Low
- Medium
- High
- Urgent

### 5. Task Management

Tasks help teams break projects into manageable pieces of work.

Task capabilities include:

- Create, update, and manage tasks.
- Assign tasks to team members.
- Set priorities and due dates.
- Track task status.
- Organize tasks within projects.
- Manage subtasks.
- Apply permission rules to task operations.

**Task statuses:**
- To Do
- In Progress
- In Review
- Done
- Blocked

### 6. Authentication and Security

Planora includes a custom authentication implementation using Django REST Framework and JWT.

Security-related features include:

- User registration.
- Login using username or email.
- JWT-based authentication.
- Access-token refresh.
- HttpOnly authentication cookies.
- CSRF protection.
- Protected API endpoints.
- Backend-side permission validation.

Authentication is designed to work across the frontend and backend while keeping sensitive authentication tokens out of JavaScript-accessible storage.

---

## 🏗️ Technology Stack

Planora uses a modern full-stack architecture that combines a responsive frontend, a structured backend, a relational database, and infrastructure for asynchronous and real-time operations.

| Technology | Purpose |
|---|---|
| Next.js | Frontend framework |
| React | Component-based user interface |
| TypeScript | Type safety and maintainability |
| Tailwind CSS | Responsive styling |
| TanStack Query | Server-state and API data management |
| Python | Backend programming language |
| Django | Backend framework |
| Django REST Framework | REST API development |
| SimpleJWT | JWT authentication |
| PostgreSQL | Relational database |
| Supabase | Managed PostgreSQL infrastructure |
| Django Channels | WebSocket and real-time capabilities |
| Redis | Caching and real-time message infrastructure |
| Celery | Background task processing |
| Docker | Containerization and development infrastructure |
| GitHub Actions | CI/CD automation |
| Vercel | Frontend deployment |
| Render | Backend deployment |

---

## 💡 Why This Technology Stack?

The stack was selected to support the needs of a multi-tenant project management platform, particularly organization management, permissions, collaboration, and future scalability.

### Next.js + React + TypeScript

A project management platform needs an interactive interface with multiple workspaces, dashboards, project views, task forms, and member management screens.

Next.js provides:

- File-based routing.
- App Router architecture.
- Server and client rendering capabilities.
- Production build optimizations.
- Flexible API proxy and deployment integration.

React makes reusable interfaces practical, while TypeScript helps catch errors in API responses, application state, and component props.

Together, they provide a maintainable frontend for a feature-rich SaaS application.

### Django + Django REST Framework

Django is particularly suitable for Planora because the application has complex relationships between users, organizations, memberships, projects, and tasks.

Its strengths include:

- Mature authentication and authorization foundations.
- ORM-based relational data management.
- Structured application architecture.
- Powerful model relationships.
- Middleware and request processing.
- Backend validation and permission enforcement.

Django REST Framework makes it easier to expose these capabilities through REST APIs.

For a platform where one user may belong to multiple organizations with different roles, centralized backend permission checks are especially important.

### PostgreSQL + Supabase

Organization and project management data is highly relational.

For example:

- A user can belong to multiple organizations.
- An organization can contain multiple members.
- Memberships have roles.
- An organization can contain multiple projects.
- Projects can have multiple members.
- Projects contain tasks and subtasks.

PostgreSQL is a strong choice because it provides:

- Relational integrity.
- Foreign-key constraints.
- Transactions.
- Indexing.
- Complex queries.
- Reliable data consistency.

Supabase provides managed PostgreSQL infrastructure, reducing the operational burden of maintaining a database server.

This combination is well suited to Planora's multi-tenant data model.

### Django Channels + Redis

Modern project management applications benefit from real-time updates.

For example, when a teammate updates a task, other project members should eventually be able to see the change without manually refreshing the page.

Django Channels provides WebSocket support, while Redis can act as the channel-layer message transport.

This architecture supports capabilities such as:

- Live task updates.
- Collaborative project activity.
- Real-time notifications.
- Multi-user event broadcasting.

Redis also provides infrastructure that can be used by background processing systems.

### Celery

Not every operation should block an HTTP request.

Email invitations, notification delivery, and scheduled background operations are examples of work that can benefit from asynchronous processing.

Celery allows such operations to run outside the main request-response cycle.

This helps keep the application responsive as background workloads increase.

### Docker + GitHub Actions

Docker helps standardize development and deployment environments.

GitHub Actions provides a foundation for automating tasks such as:

- Running tests.
- Checking code quality.
- Validating builds.
- Executing deployment workflows.

Together, they support more consistent development and release processes.

### Vercel + Render

The frontend and backend are deployed independently.

- Vercel hosts the Next.js frontend.
- Render hosts the Django backend.
- Supabase provides managed PostgreSQL infrastructure.

Separating these services makes it easier to scale, configure, and maintain individual application components.

---

## 🧩 System Architecture

```text
                    Users / Web Browser
                            |
                            v
                  Next.js Frontend
                  React + TypeScript
                            |
                            | REST API / WebSocket
                            v
                   Django Backend
                  Django REST Framework
                            |
          +-----------------+-----------------+
          |                 |                 |
          v                 v                 v
      PostgreSQL          Redis             Celery
      (Supabase)       Channel Layer     Background Jobs
          |                 |                 |
          v                 v                 v
   Organizations       WebSocket          Emails and
   Memberships         Events             Async Tasks
   Projects
   Tasks
```

### Organization-Centric Data Model

The core application relationships can be represented as:

```text
User
 |
 +---- Membership ---- Organization
 |                         |
 |                         +---- Projects
 |                                  |
 |                                  +---- Project Members
 |                                  |
 |                                  +---- Tasks
 |                                         |
 |                                         +---- Subtasks
 |
 +---- Membership in other organizations
```

This structure allows a user to participate in multiple organizations while maintaining separate organization memberships and permissions.

---

## 📁 Project Structure

```text
project-management-saas/
│
├── backend/
│   ├── accounts/
│   ├── organizations/
│   ├── projects/
│   ├── config/
│   ├── manage.py
│   └── requirements.txt
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   └── lib/
│   ├── package.json
│   └── next.config.ts
│
└── .gitignore
```

The backend and frontend are maintained separately within one repository.

---

## ⚙️ Local Development Setup

### Prerequisites

Install the following:

- Python
- Node.js and npm
- PostgreSQL or a Supabase PostgreSQL project
- Git
- Redis (for real-time and background processing features)

### 1. Clone the Repository

```bash
git clone https://github.com/vedicopthegreat-sudo/planora-project-management-saas.git

cd planora-project-management-saas
```

### 2. Backend Setup

Open a terminal in the project root:

```powershell
cd backend

python -m venv venv

.\venv\Scripts\Activate.ps1

pip install -r requirements.txt
```

Configure the backend environment variables using your local database and security settings.

Example configuration keys:

```env
DJANGO_SECRET_KEY=your-secret-key
DJANGO_DEBUG=True
DATABASE_URL=your-database-url
REDIS_URL=your-redis-url
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1
```

Do not commit real secrets or production credentials.

Run migrations:

```powershell
python manage.py migrate
```

Start the Django development server:

```powershell
python manage.py runserver
```

Backend development address:

```text
http://localhost:8000
```

### 3. Frontend Setup

Open another terminal:

```powershell
cd frontend

npm install
```

Create a local `.env.local` file:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Start the frontend:

```powershell
npm run dev
```

Frontend development address:

```text
http://localhost:3000
```

### 4. TypeScript Validation

From the frontend directory:

```powershell
npx tsc --noEmit
```

---

## 🔐 Security Considerations

Planora follows a backend-first security approach.

Important considerations include:

- Keep Django's secret key private.
- Never commit `.env` or `.env.local` files.
- Use HTTPS in production.
- Keep authentication cookies HttpOnly and Secure in production.
- Configure CSRF trusted origins correctly.
- Configure CORS for approved frontend origins.
- Validate organization membership on the backend.
- Enforce role-based permissions on protected endpoints.
- Avoid exposing sensitive tokens in browser storage or logs.

---

## 🚀 Deployment

Planora uses separate hosting services:

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | Supabase |
| Redis | Redis-compatible hosting service |

Production deployment requires correctly configured environment variables, database connectivity, allowed hosts, CORS origins, CSRF trusted origins, and secure cookie settings.

---

## 🛣️ Development Roadmap

The project is designed to grow beyond basic project and task management.

Planned and ongoing collaboration improvements include:

- Kanban drag-and-drop.
- List and calendar views.
- Task comments.
- User mentions.
- File attachments.
- Project activity feeds.
- In-app notifications.
- Email notifications.
- Real-time task synchronization.
- More advanced project analytics.

---

## 🎯 Project Goals

Planora aims to provide a centralized workspace where teams can:

1. Create and manage organizations.
2. Invite and manage team members.
3. Assign responsibilities through role-based permissions.
4. Organize projects and tasks.
5. Collaborate within controlled workspaces.
6. Track progress and manage team activities.
7. Expand their workflow without losing organization-level data separation.

The central idea is simple:

**One platform. Multiple organizations. Controlled access. Organized projects. Better teamwork.**

---

## 👨‍💻 Author

**Developed by:** Vedic Opt The Great

**Studio:** Oxiva Studio

**Project:** Planora — Full-Stack Project Management SaaS

**GitHub:** https://github.com/vedicopthegreat-sudo/planora-project-management-saas

**Live Application:** https://planora-wheat-eight.vercel.app/

---

## 📄 License

Add your preferred open-source license before distributing or reusing this project. Until a license is included in the repository, all rights remain with the copyright holder.