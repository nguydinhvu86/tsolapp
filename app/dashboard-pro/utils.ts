import {
    CalendarEventItem,
    DashboardPeriod,
    DashboardProPayload,
    InternalSearchHit,
    TaskItem,
} from './types';

export function formatVndCompact(val: number): string {
    const abs = Math.abs(val || 0);
    const sign = val < 0 ? '-' : '';
    if (abs >= 1_000_000_000) {
        return `${sign}${(abs / 1_000_000_000).toFixed(2).replace(/\.00$/, '')} Tỷ`;
    }
    if (abs >= 1_000_000) {
        return `${sign}${Math.round(abs / 1_000_000).toLocaleString('vi-VN')} Tr`;
    }
    if (abs >= 1_000) {
        return `${sign}${Math.round(abs / 1_000).toLocaleString('vi-VN')}k`;
    }
    return `${sign}${Math.round(abs).toLocaleString('vi-VN')} ₫`;
}

export function formatVndFull(val: number): string {
    return `${Math.round(val || 0).toLocaleString('vi-VN')} ₫`;
}

export function calcGrowthPct(curr: number, prev: number): number | null {
    if (prev > 0) return Number((((curr - prev) / prev) * 100).toFixed(1));
    if (prev < 0) return Number((((curr - prev) / Math.abs(prev)) * 100).toFixed(1));
    if (curr === 0) return 0;
    return null; // Previous period was 0; avoid misleading +100% / +infinity
}

export function normalizeVi(text: string): string {
    return (text || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .trim();
}

export function getTodayIso(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function getTimeGreeting(): { text: string; briefSubtitle: string } {
    const h = new Date().getHours();
    if (h < 12) {
        return {
            text: 'Báo cáo Điều hành Buổi sáng',
            briefSubtitle: 'Toàn bộ chỉ số tài chính, công việc ưu tiên và lịch công tác trong ngày đã được tổng hợp.',
        };
    }
    if (h < 18) {
        return {
            text: 'Báo cáo Điều hành Buổi chiều',
            briefSubtitle: 'Cập nhật tiến độ vận hành, dòng tiền thực thu và các hồ sơ trọng yếu cần quyết định.',
        };
    }
    return {
        text: 'Tổng hợp Điều hành Cuối ngày',
        briefSubtitle: 'Rà soát kết quả kinh doanh trong ngày, hạng mục tồn đọng và kế hoạch làm việc ngày kế tiếp.',
    };
}

/**
 * Generates and downloads a UTF-8 BOM Executive CSV report that opens cleanly in Microsoft Excel
 */
export function exportExecutiveReportCsv(data: DashboardProPayload, period: DashboardPeriod): void {
    const periodLabel = period === 'year' ? 'Năm nay' : period === 'quarter' ? 'Quý này' : 'Tháng này';
    // Mitigate CSV Formula Injection (CWE-1236) in Excel/LibreOffice
    const esc = (v: unknown) => {
        const raw = String(v ?? '');
        const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
        return `"${safe.replace(/"/g, '""')}"`;
    };

    const fmtGrowth = (curr: number, prev: number) => {
        const g = calcGrowthPct(curr, prev);
        return g === null ? 'Mới phát sinh' : `${g >= 0 ? '+' : ''}${g}%`;
    };

    const rows: string[][] = [
        ['BÁO CÁO ĐIỀU HÀNH DOANH NGHIỆP', data.brandName, `Kỳ báo cáo: ${periodLabel}`, `Phạm vi: ${data.scopeLabel}`, `Ngày xuất: ${new Date().toLocaleString('vi-VN')}`],
        [],
        ['I. CHỈ SỐ HIỆU QUẢ CỐT LÕI (KPI)', 'Giá trị hiện tại', 'Kỳ liền trước', 'Tăng trưởng / Ghi chú'],
        ['Doanh thu ghi nhận theo hóa đơn (VND)', String(data.kpi.revenue), String(data.kpi.revenuePrev), `${fmtGrowth(data.kpi.revenue, data.kpi.revenuePrev)} (${data.kpi.invoicesCount} HĐ)`],
        ['Dòng tiền thực thu (VND)', String(data.kpi.cashCollected), String(data.kpi.cashCollectedPrev), `${fmtGrowth(data.kpi.cashCollected, data.kpi.cashCollectedPrev)} (${data.kpi.paymentsCount} phiếu thu)`],
        ['Công nợ phải thu quá hạn (VND)', String(data.kpi.overdueDebt), String(data.kpi.overdueDebtPrev), `${data.kpi.overdueInvoiceCount} HĐ quá hạn (${data.kpi.overdueRatioOfAr}% tổng AR)`],
        ['Dòng tiền ròng kỳ Thu - Chi (VND)', String(data.kpi.netCashFlow), String(data.kpi.netCashFlowPrev), `Tổng chi thực tế: ${data.kpi.cashOutflowTotal} | Biên dòng tiền: ${data.kpi.cashMarginPct}%`],
        ...(data.capabilities.canViewLiquidity
            ? [['Tổng thanh khoản ngân hàng & quỹ (VND)', String(data.kpi.totalLiquidity), '-', `${data.financeAccounts.length} tài khoản`]]
            : []),
        [],
        ['II. BÁO CÁO KẾT QUẢ KINH DOANH TÓM TẮT (P&L DỒN TÍCH)', 'Giá trị (VND)', 'Tỷ trọng / Chỉ số'],
        ['Doanh thu ghi nhận', String(data.pnl.grossRevenue), '100%'],
        ['Chi phí mua hàng NCC theo HĐ mua', String(data.pnl.cogsAndPurchasing), '-'],
        ['Lợi nhuận gộp ước tính', String(data.pnl.grossProfit), `Biên gộp: ${data.pnl.grossMarginPct}%`],
        ['Chi phí vận hành (OPEX)', String(data.pnl.operatingExpenses), '-'],
        ['Lợi nhuận thuần từ HĐKD', String(data.pnl.netOperatingProfit), `Biên ròng: ${data.pnl.netMarginPct}% | DSO: ${data.pnl.dsoDays}N | DPO: ${data.pnl.dpoDays}N`],
        [],
        ['III. PHÂN TÍCH TUỔI NỢ PHẢI THU (AR AGING)', 'Số chứng từ', 'Giá trị (VND)'],
        ...data.arAging.map(b => [b.label, String(b.count), String(b.amount)]),
        [],
        ['IV. KHÁCH HÀNG TRỌNG ĐIỂM TRONG KỲ', 'Số hóa đơn', 'Tổng doanh số (VND)', 'Đã thanh toán (VND)', 'Công nợ còn lại (VND)'],
        ...data.topCustomers.map(c => [c.name, String(c.invoicesCount), String(c.revenue), String(c.paid), String(c.debt)]),
        [],
        ['V. HIỆU SUẤT ĐỘI NGŨ KINH DOANH TRONG KỲ', 'Vai trò', 'Doanh thu (VND)', 'Số hóa đơn', 'Tỷ trọng (%)'],
        ...data.topSales.map(s => [s.name, s.role, String(s.revenue), String(s.dealsClosed), `${s.sharePct}%`]),
        [],
        ['VI. HỒ SƠ CHỜ PHÊ DUYỆT', 'Phân loại', 'Người đề xuất', 'Giá trị (VND)', 'Trạng thái'],
        ...data.approvals.map(a => [a.title, a.type, a.requester, String(a.amount || 0), a.meta]),
    ];

    const csv = '\uFEFF' + rows.map(r => r.map(esc).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Bao_Cao_Dieu_Hanh_${getTodayIso()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

/**
 * Instant client-side Vietnamese accent-insensitive search across ALL internal ERP workspace entities
 */
export function searchLocalWorkspaceData(
    rawQuery: string,
    data: DashboardProPayload,
    extraTasks: TaskItem[] = [],
    extraEvents: CalendarEventItem[] = []
): InternalSearchHit[] {
    const q = normalizeVi(rawQuery);
    if (!q) return [];

    const tokens = q.split(/\s+/).filter(Boolean);
    const matches = (...fields: Array<string | undefined | null>) => {
        const hay = normalizeVi(fields.filter(Boolean).join(' '));
        return tokens.every(tok => hay.includes(tok));
    };

    const hits: InternalSearchHit[] = [];

    const allTasks = [...extraTasks, ...data.tasks];
    allTasks.forEach(t => {
        if (matches(t.title, t.assignee, t.customerName, t.priority, t.dueLabel, 'cong viec task viec')) {
            hits.push({
                id: `task-${t.id}`,
                category: 'task',
                categoryLabel: 'Công việc',
                title: t.title,
                subtitle: `${t.assignee}${t.customerName ? ` • ${t.customerName}` : ''} • ${t.dueLabel}`,
                badge: t.isOverdue ? 'QUÁ HẠN' : t.priority,
                href: '/tasks',
            });
        }
    });

    const allEvents = [...extraEvents, ...data.calendarEvents];
    allEvents.forEach(ev => {
        if (matches(ev.title, ev.subtitle, ev.dateIso, ev.type, 'lich bieu cong tac su kien hop hen')) {
            hits.push({
                id: `cal-${ev.id}`,
                category: 'calendar',
                categoryLabel: 'Lịch công tác',
                title: ev.title,
                subtitle: `${ev.dateIso}${ev.timeLabel ? ` (${ev.timeLabel})` : ''}${ev.subtitle ? ` • ${ev.subtitle}` : ''}`,
                badge: ev.type.toUpperCase(),
                amount: ev.amount,
                href: ev.href || '/dashboard-pro',
            });
        }
    });

    data.topCustomers.forEach(c => {
        if (matches(c.name, 'khach hang cong no kh', c.debt > 0 ? 'no qua han' : 'da thanh toan')) {
            hits.push({
                id: `cust-${c.id}`,
                category: 'customer',
                categoryLabel: 'Khách hàng',
                title: c.name,
                subtitle: `${c.invoicesCount} hóa đơn • Doanh số ${formatVndCompact(c.revenue)}${c.debt > 0 ? ` • Dư nợ ${formatVndCompact(c.debt)}` : ' • Thanh toán đủ'}`,
                badge: c.debt > 0 ? 'DƯ NỢ' : 'ĐÚNG HẠN',
                amount: c.debt > 0 ? c.debt : c.revenue,
                href: '/customers',
            });
        }
    });

    data.projects.forEach(p => {
        if (matches(p.code, p.name, p.customerName, p.status, 'du an project')) {
            hits.push({
                id: `proj-${p.id}`,
                category: 'project',
                categoryLabel: 'Dự án',
                title: `${p.code} • ${p.name}`,
                subtitle: `${p.customerName} • Tiến độ ${p.progress}% • ${p.dueLabel}`,
                badge: `${p.progress}%`,
                amount: p.estimatedValue,
                href: '/projects',
            });
        }
    });

    data.lowStock.forEach(item => {
        if (matches(item.sku, item.name, item.warehouseName, 'kho ton kho san pham het hang')) {
            hits.push({
                id: `prod-${item.id}`,
                category: 'product',
                categoryLabel: 'Kho & Vật tư',
                title: `${item.sku} — ${item.name}`,
                subtitle: `${item.warehouseName} • Tồn hiện tại ${item.quantity}/${item.minStockLevel} ${item.unit}`,
                badge: 'DƯỚI ĐỊNH MỨC',
                href: '/inventory/reports',
            });
        }
    });

    data.approvals.forEach(ap => {
        if (matches(ap.title, ap.requester, ap.meta, ap.type, 'duyet phe duyet po chi phi nghi phep')) {
            hits.push({
                id: `ap-${ap.id}`,
                category: 'approval',
                categoryLabel: 'Chờ phê duyệt',
                title: ap.title,
                subtitle: `${ap.requester} • ${ap.meta}`,
                badge: ap.type,
                amount: ap.amount,
                href: ap.href,
            });
        }
    });

    data.topSales.forEach(s => {
        if (matches(s.name, s.role, 'nhan su sales kinh doanh')) {
            hits.push({
                id: `staff-${s.id}`,
                category: 'staff',
                categoryLabel: 'Nhân sự',
                title: s.name,
                subtitle: `${s.role} • ${s.dealsClosed} hóa đơn • Đóng góp ${s.sharePct}%${s.conversionRate !== null ? ` • Chốt Lead ${s.conversionRate}%` : ''}`,
                amount: s.revenue,
                href: '/leaderboard',
            });
        }
    });

    data.internalDocs.forEach(doc => {
        if (matches(doc.code, doc.title, doc.category, 'tai lieu quy trinh chinh sach noi bo sop')) {
            hits.push({
                id: `doc-${doc.id}`,
                category: 'document',
                categoryLabel: 'Tài liệu nội bộ',
                title: `${doc.code} — ${doc.title}`,
                subtitle: `${doc.category} • ${doc.updatedLabel}`,
                badge: 'VĂN BẢN',
                href: doc.href,
            });
        }
    });

    data.announcements.forEach(an => {
        if (matches(an.title, an.content, an.author, 'thong bao noi bo quy dinh')) {
            hits.push({
                id: `an-${an.id}`,
                category: 'document',
                categoryLabel: 'Thông báo nội bộ',
                title: an.title,
                subtitle: `${an.author} • ${an.timeLabel}`,
                badge: an.isUrgent ? 'TRỌNG TÂM' : 'THÔNG BÁO',
                href: '/dashboard',
            });
        }
    });

    return hits;
}

export interface InternalQaSummary {
    title: string;
    answer: string;
    metrics: { label: string; value: string; tone: 'emerald' | 'cyan' | 'amber' | 'rose' }[];
    matchedHits: InternalSearchHit[];
    actionLabel: string;
    actionHref: string;
}

export function answerInternalQuestion(
    rawQuery: string,
    data: DashboardProPayload,
    extraTasks: TaskItem[] = [],
    extraEvents: CalendarEventItem[] = [],
    liveHits: InternalSearchHit[] = []
): InternalQaSummary {
    const q = normalizeVi(rawQuery);
    const todayIso = getTodayIso();
    const allTasks = [...extraTasks, ...data.tasks];
    const allEvents = [...extraEvents, ...data.calendarEvents];

    // 1. Báo cáo P&L / Lợi nhuận
    if (q.includes('p&l') || q.includes('pnl') || q.includes('loi nhuan') || q.includes('ket qua kinh doanh') || q.includes('chi phi')) {
        return {
            title: 'Tổng hợp Kết quả Kinh doanh (P&L) & Cơ cấu Chi phí',
            answer: `Doanh thu thuần ghi nhận đạt ${formatVndCompact(data.pnl.grossRevenue)}, lợi nhuận gộp đạt ${formatVndCompact(data.pnl.grossProfit)} (biên gộp ${data.pnl.grossMarginPct}%). Sau khi trừ chi phí vận hành ${formatVndCompact(data.pnl.operatingExpenses)}, lợi nhuận thuần từ hoạt động kinh doanh đạt ${formatVndCompact(data.pnl.netOperatingProfit)} (biên ròng ${data.pnl.netMarginPct}%).`,
            metrics: [
                { label: 'Lợi nhuận gộp', value: `${formatVndCompact(data.pnl.grossProfit)} (${data.pnl.grossMarginPct}%)`, tone: 'emerald' },
                { label: 'Lợi nhuận thuần', value: `${formatVndCompact(data.pnl.netOperatingProfit)} (${data.pnl.netMarginPct}%)`, tone: 'cyan' },
                data.capabilities.canViewLiquidity
                    ? { label: 'Tổng quỹ thanh khoản', value: formatVndCompact(data.kpi.totalLiquidity), tone: 'amber' }
                    : { label: 'Dòng tiền ròng kỳ', value: formatVndCompact(data.kpi.netCashFlow), tone: 'amber' },
            ],
            matchedHits: data.expenseBreakdown.map((ex, idx) => ({
                id: `qa-exp-${idx}`,
                category: 'invoice',
                categoryLabel: 'Cơ cấu chi phí',
                title: ex.name,
                subtitle: `Tỷ trọng ${ex.percent}% tổng chi phí trong kỳ`,
                amount: ex.amount,
                href: '/sales/expenses',
            })),
            actionLabel: 'Mở Báo cáo Tài chính & BI',
            actionHref: '/executive-bi',
        };
    }

    // 2. Lịch công tác hôm nay
    if (q.includes('lich') || q.includes('hom nay') || q.includes('cuoc hop') || q.includes('su kien')) {
        const todayEvents = allEvents.filter(e => e.dateIso === todayIso);
        const todayTasks = allTasks.filter(t => t.isToday);
        return {
            title: `Lịch công tác & Mốc thời hạn hôm nay (${todayIso})`,
            answer: todayEvents.length > 0
                ? `Hôm nay ghi nhận ${todayEvents.length} hạng mục trên lịch điều hành, bao gồm ${todayEvents.filter(e => e.type === 'meeting').length} lịch họp, ${todayEvents.filter(e => e.type === 'task').length} thời hạn công việc và ${todayEvents.filter(e => e.type === 'invoice').length} mốc đáo hạn thanh toán.`
                : `Chưa ghi nhận lịch công tác nào trong ngày hôm nay. Quý vị có thể khởi tạo trực tiếp tại phân mục Lịch Công Tác bên dưới.`,
            metrics: [
                { label: 'Lịch trình hôm nay', value: `${todayEvents.length} hạng mục`, tone: 'cyan' },
                { label: 'Hạn công việc hôm nay', value: `${todayTasks.length} đầu việc`, tone: 'amber' },
                { label: 'Hồ sơ chờ phê duyệt', value: `${data.approvals.length} hồ sơ`, tone: 'emerald' },
            ],
            matchedHits: todayEvents.map(ev => ({
                id: `qa-ev-${ev.id}`,
                category: 'calendar',
                categoryLabel: 'Lịch hôm nay',
                title: ev.title,
                subtitle: `${ev.timeLabel || 'Trong ngày'}${ev.subtitle ? ` • ${ev.subtitle}` : ''}`,
                badge: ev.type.toUpperCase(),
                amount: ev.amount,
                href: ev.href || '/tasks',
            })),
            actionLabel: 'Mở phân hệ Quản trị Công việc',
            actionHref: '/tasks',
        };
    }

    // 3. Công việc quá hạn
    if ((q.includes('qua han') && !q.includes('no')) || q.includes('viec') || q.includes('task') || q.includes('can gap')) {
        const overdue = allTasks.filter(t => t.isOverdue);
        const urgent = allTasks.filter(t => t.priority === 'URGENT' || t.priority === 'HIGH');
        return {
            title: 'Danh mục Công việc Ưu tiên & Vượt Thời Hạn',
            answer: `Hệ thống đang theo dõi ${allTasks.length} hạng mục đang mở, trong đó có ${overdue.length} hạng mục đã quá hạn cam kết và ${urgent.length} hạng mục mức độ ưu tiên Khẩn cấp / Cao cần tập trung chỉ đạo.`,
            metrics: [
                { label: 'Vượt thời hạn', value: `${overdue.length} hạng mục`, tone: overdue.length > 0 ? 'rose' : 'emerald' },
                { label: 'Ưu tiên Khẩn / Cao', value: `${urgent.length} hạng mục`, tone: 'amber' },
                { label: 'Tổng đang thực hiện', value: `${allTasks.length} hạng mục`, tone: 'cyan' },
            ],
            matchedHits: allTasks.slice(0, 6).map(t => ({
                id: `qa-task-${t.id}`,
                category: 'task',
                categoryLabel: t.isOverdue ? 'Quá hạn' : 'Công việc',
                title: t.title,
                subtitle: `${t.assignee}${t.customerName ? ` • ${t.customerName}` : ''} • ${t.dueLabel}`,
                badge: t.priority,
                href: '/tasks',
            })),
            actionLabel: 'Mở toàn bộ Danh sách Công việc',
            actionHref: '/tasks',
        };
    }

    // 4. Phân tích tuổi nợ & Công nợ quá hạn
    if (q.includes('tuoi no') || q.includes('no') || q.includes('thu hoi') || q.includes('cong no')) {
        const debtors = data.topCustomers.filter(c => c.debt > 0).sort((a, b) => b.debt - a.debt);
        return {
            title: 'Báo cáo Công nợ Phải thu & Phân kỳ Tuổi nợ (AR Aging)',
            answer: debtors.length > 0
                ? `Tổng dư nợ phải thu hiện đạt ${formatVndCompact(data.pnl.arTotal)} (DSO: ${data.pnl.dsoDays} ngày), trong đó có ${data.kpi.overdueInvoiceCount} hóa đơn quá hạn với tổng giá trị ${formatVndCompact(data.kpi.overdueDebt)}. Ghi nhận ${debtors.length} khách hàng trọng điểm còn dư nợ cần đôn đốc thu hồi.`
                : `Chất lượng công nợ duy trì ở mức an toàn; chưa ghi nhận khoản nợ quá hạn trọng yếu.`,
            metrics: [
                { label: 'Tổng công nợ quá hạn', value: formatVndCompact(data.kpi.overdueDebt), tone: data.kpi.overdueDebt > 0 ? 'rose' : 'emerald' },
                { label: 'Kỳ thu tiền BQ (DSO)', value: `${data.pnl.dsoDays} ngày`, tone: 'cyan' },
                { label: 'Chứng từ quá hạn', value: `${data.kpi.overdueInvoiceCount} hóa đơn`, tone: 'amber' },
            ],
            matchedHits: debtors.map(c => ({
                id: `qa-debt-${c.id}`,
                category: 'customer',
                categoryLabel: 'Công nợ khách hàng',
                title: c.name,
                subtitle: `Đã thu ${formatVndCompact(c.paid)} / Tổng ${formatVndCompact(c.revenue)} • Giao dịch ${c.lastOrderLabel}`,
                badge: c.health === 'critical' ? 'QUÁ HẠN' : 'THEO DÕI',
                amount: c.debt,
                href: '/accounting/debts',
            })),
            actionLabel: 'Mở Sổ Quản trị Công nợ',
            actionHref: '/accounting/debts',
        };
    }

    // 5. Hồ sơ chờ phê duyệt
    if (q.includes('duyet') || q.includes('de xuat') || q.includes('phe duyet') || q.includes('po')) {
        const totalAmt = data.approvals.reduce((s, a) => s + (a.amount || 0), 0);
        return {
            title: 'Danh mục Hồ sơ & Đề xuất Chờ Phê duyệt',
            answer: `Hiện có ${data.approvals.length} hồ sơ đang nằm trong hàng đợi phê duyệt cấp quản lý với tổng giá trị đề nghị ${formatVndCompact(totalAmt)}.`,
            metrics: [
                { label: 'Hồ sơ chờ xử lý', value: `${data.approvals.length} hồ sơ`, tone: 'amber' },
                { label: 'Tổng giá trị trình duyệt', value: formatVndCompact(totalAmt), tone: 'cyan' },
                { label: 'Mức độ khẩn cấp', value: `${data.approvals.filter(a => a.urgency === 'urgent').length} hồ sơ`, tone: 'rose' },
            ],
            matchedHits: data.approvals.map(ap => ({
                id: `qa-ap-${ap.id}`,
                category: 'approval',
                categoryLabel: 'Chờ phê duyệt',
                title: ap.title,
                subtitle: `${ap.requester} • ${ap.meta}`,
                badge: ap.type,
                amount: ap.amount,
                href: ap.href,
            })),
            actionLabel: 'Mở Trung tâm Phê duyệt tập trung',
            actionHref: '/accounting/approvals',
        };
    }

    // 6. Cảnh báo tồn kho
    if (q.includes('kho') || q.includes('ton') || q.includes('het hang') || q.includes('san pham')) {
        return {
            title: 'Giám sát Tồn kho & Vật tư Dưới Định mức An toàn',
            answer: data.lowStock.length > 0
                ? `Ghi nhận ${data.lowStock.length} mã vật tư / thiết bị có lượng tồn kho thực tế thấp hơn định mức tối thiểu (Min Stock). Cần triển khai kế hoạch mua sắm bổ sung để đảm bảo tiến độ giao hàng và dự án.`
                : 'Toàn bộ danh mục sản phẩm tại các kho đều duy trì trên ngưỡng tồn kho an toàn.',
            metrics: [
                { label: 'SKU dưới định mức', value: `${data.lowStock.length} mã`, tone: data.lowStock.length > 0 ? 'rose' : 'emerald' },
                { label: 'Tồn thấp nhất', value: data.lowStock[0] ? `${data.lowStock[0].quantity} ${data.lowStock[0].unit}` : 'An toàn', tone: 'amber' },
                { label: 'Điểm Vận hành', value: `${data.healthPillars.operations}/100`, tone: 'cyan' },
            ],
            matchedHits: data.lowStock.map(item => ({
                id: `qa-stk-${item.id}`,
                category: 'product',
                categoryLabel: 'Cảnh báo tồn kho',
                title: `${item.sku} — ${item.name}`,
                subtitle: `${item.warehouseName} • Tồn hiện tại ${item.quantity}/${item.minStockLevel} ${item.unit}`,
                badge: 'CẦN BỔ SUNG',
                href: '/inventory/reports',
            })),
            actionLabel: 'Mở Báo cáo Tồn kho Chi tiết',
            actionHref: '/inventory/reports',
        };
    }

    // 7. Tài liệu, quy trình & thông báo nội bộ
    if (q.includes('tai lieu') || q.includes('quy trinh') || q.includes('quy dinh') || q.includes('chinh sach') || q.includes('noi bo') || q.includes('thong bao')) {
        const docHits: InternalSearchHit[] = [
            ...data.internalDocs.map(d => ({
                id: `qa-doc-${d.id}`,
                category: 'document' as const,
                categoryLabel: d.category,
                title: `${d.code} — ${d.title}`,
                subtitle: d.updatedLabel,
                badge: 'VĂN BẢN',
                href: d.href,
            })),
            ...data.announcements.map(a => ({
                id: `qa-ann-${a.id}`,
                category: 'document' as const,
                categoryLabel: 'Thông báo nội bộ',
                title: a.title,
                subtitle: `${a.author} • ${a.timeLabel}`,
                badge: a.isUrgent ? 'TRỌNG TÂM' : 'THÔNG BÁO',
                href: '/dashboard',
            })),
        ];
        return {
            title: 'Hệ thống Văn bản Quy trình & Thông báo Nội bộ',
            answer: `Tổng hợp ${data.internalDocs.length} văn bản quy trình chuẩn (SOP) cùng ${data.announcements.length} thông báo điều hành mới nhất đang có hiệu lực.`,
            metrics: [
                { label: 'Văn bản quy trình', value: `${data.internalDocs.length} tài liệu`, tone: 'cyan' },
                { label: 'Thông báo ban hành', value: `${data.announcements.length} thông báo`, tone: 'amber' },
                { label: 'Nhân sự trực tuyến', value: `${data.hrOps.onlineNow}/${data.hrOps.totalStaff}`, tone: 'emerald' },
            ],
            matchedHits: docHits,
            actionLabel: 'Mở Kho Tài liệu T-Drive',
            actionHref: '/library',
        };
    }

    // 8. Generic keyword search
    const localHits = searchLocalWorkspaceData(rawQuery, data, extraTasks, extraEvents);
    const mergedMap = new Map<string, InternalSearchHit>();
    [...liveHits, ...localHits].forEach(h => {
        const key = `${h.category}-${normalizeVi(h.title)}`;
        if (!mergedMap.has(key)) mergedMap.set(key, h);
    });
    const combinedHits = Array.from(mergedMap.values());

    if (combinedHits.length > 0) {
        const categories = Array.from(new Set(combinedHits.map(h => h.categoryLabel)));
        return {
            title: `Kết quả tra cứu dữ liệu nội bộ cho "${rawQuery.trim()}"`,
            answer: `Tìm thấy ${combinedHits.length} bản ghi phù hợp thuộc ${categories.length} nhóm dữ liệu: ${categories.join(', ')}. Chọn trực tiếp từng mục bên dưới để truy cập hồ sơ chi tiết.`,
            metrics: [
                { label: 'Tổng bản ghi khớp', value: `${combinedHits.length} kết quả`, tone: 'cyan' },
                { label: 'Phân hệ liên quan', value: `${categories.length} nhóm`, tone: 'emerald' },
                { label: 'Nguồn dữ liệu', value: data.scope === 'company' ? 'ERP Toàn công ty' : 'ERP Cá nhân', tone: 'amber' },
            ],
            matchedHits: combinedHits.slice(0, 8),
            actionLabel: 'Truy cập phân hệ liên quan',
            actionHref: combinedHits[0]?.href || '/dashboard-pro',
        };
    }

    return {
        title: `Không tìm thấy dữ liệu khớp với "${rawQuery.trim()}"`,
        answer: `Vui lòng thử lại bằng từ khóa ngắn gọn hơn như tên khách hàng, mã hóa đơn, mã dự án, mã sản phẩm hoặc lựa chọn các chuyên mục tra cứu nhanh phía trên.`,
        metrics: [
            { label: 'Công việc đang mở', value: `${allTasks.length} hạng mục`, tone: 'cyan' },
            { label: 'Lịch trình hôm nay', value: `${allEvents.filter(e => e.dateIso === todayIso).length} mục`, tone: 'emerald' },
            { label: 'Hồ sơ chờ duyệt', value: `${data.approvals.length} hồ sơ`, tone: 'amber' },
        ],
        matchedHits: [],
        actionLabel: 'Mở Quản trị Công việc',
        actionHref: '/tasks',
    };
}
