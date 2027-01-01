import { prisma } from '@/lib/prisma';
import { requirePagePermission } from '@/lib/permissions';
import { ProjectListClient } from './ProjectListClient';
import { getProjects } from './actions';

export const metadata = { title: 'Quản Lý Dự Án' };

export default async function ProjectsPage({
    searchParams,
}: {
    searchParams: { status?: string; }
}) {
    // Require authenticated internal staff with PROJECTS_VIEW or TASKS_VIEW
    await requirePagePermission(['PROJECTS_VIEW', 'TASKS_VIEW']);

    // Fetch projects using the server action to handle permissions
    const projects = await getProjects(searchParams);

    const users = await prisma.user.findMany({
        select: { id: true, name: true, email: true, avatar: true },
        orderBy: { name: 'asc' }
    });

    const customers = await prisma.customer.findMany({
        select: { id: true, name: true, code: true },
        orderBy: { name: 'asc' }
    });

    return (
        <div className="space-y-6 w-full">
            <ProjectListClient
                initialProjects={projects as any}
                users={users}
                customers={customers}
            />
        </div>
    );
}
