import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import ProjectsClient, { PortalProjectItem } from "./ProjectsClient";

export const metadata = {
    title: "Dự án triển khai - Customer Portal",
};

export default async function PortalProjectsPage() {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "CUSTOMER") redirect("/portal/login");

    const projects = await prisma.project.findMany({
        where: { customerId: session.user.id },
        include: {
            milestones: {
                orderBy: { dueDate: "asc" },
                select: {
                    id: true,
                    name: true,
                    description: true,
                    dueDate: true,
                    status: true,
                },
            },
        },
        orderBy: { createdAt: "desc" },
    });

    const formatted: PortalProjectItem[] = projects.map((p) => {
        const totalMilestones = p.milestones.length;
        const achievedMilestones = p.milestones.filter((m) => m.status === "ACHIEVED").length;
        const progress =
            p.status === "DONE"
                ? 100
                : totalMilestones > 0
                ? Math.round((achievedMilestones / totalMilestones) * 100)
                : p.status === "RUNNING"
                ? 35
                : 0;

        return {
            id: p.id,
            code: p.code,
            name: p.name,
            description: p.description,
            type: p.type,
            status: p.status,
            priority: p.priority,
            startDate: p.startDate ? p.startDate.toISOString() : null,
            dueDate: p.dueDate ? p.dueDate.toISOString() : null,
            estimatedValue: p.estimatedValue || 0,
            progress,
            milestones: p.milestones.map((m) => ({
                id: m.id,
                name: m.name,
                description: m.description,
                dueDate: m.dueDate ? m.dueDate.toISOString() : null,
                status: m.status,
            })),
        };
    });

    return <ProjectsClient initialProjects={formatted} />;
}
