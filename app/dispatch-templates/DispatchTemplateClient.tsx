'use client'
import { confirmModal } from '@/app/components/providers/ConfirmProvider';
import { formatDate } from '@/lib/utils/formatters';

import React, { useState } from 'react';
import { DispatchTemplate } from '@prisma/client';
import { Card } from '@/app/components/ui/Card';
import { Button } from '@/app/components/ui/Button';
import { Table } from '@/app/components/ui/Table';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { Modal } from '@/app/components/ui/Modal';
import { Input } from '@/app/components/ui/Input';
import { RichTextEditor } from '@/app/components/ui/RichTextEditor';
import { TemplateVariablesGuide } from '@/app/components/ui/TemplateVariablesGuide';
import { TemplateBuilder } from '@/app/components/ui/TemplateBuilder';
import { createDispatchTemplate, updateDispatchTemplate, deleteDispatchTemplate } from './actions';
import { Plus, Edit, Trash2, Copy } from 'lucide-react';
import { useRouter } from 'next/navigation';

export function DispatchTemplateClient({ initialData }: { initialData: DispatchTemplate[] }) {
    const router = useRouter();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [formData, setFormData] = useState({ name: '', description: '', content: '', editorType: 'RICH_TEXT' });

    const { paginatedItems, paginationProps } = usePagination(initialData, 15);

    const openModal = (template?: DispatchTemplate) => {
        if (template) {
            setEditingId(template.id);
            const t = template as any;
            setFormData({
                name: template.name,
                description: template.description || '',
                content: template.content,
                editorType: t.editorType || 'RICH_TEXT'
            });
        } else {
            setEditingId(null);
            setFormData({ name: '', description: '', content: '', editorType: 'RICH_TEXT' });
        }
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setEditingId(null);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (editingId) {
            await updateDispatchTemplate(editingId, formData);
        } else {
            await createDispatchTemplate(formData);
        }
        closeModal();
        router.refresh();
    };

    const handleDelete = async (id: string) => {
        if (await confirmModal('Bạn có chắc chắn muốn xóa mẫu công văn này?')) {
            await deleteDispatchTemplate(id);
            router.refresh();
        }
    };

    const handleCopy = async (template: DispatchTemplate) => {
        const t = template as any;
        if (await confirmModal(`Bạn có muốn tạo bản sao của mẫu công văn "${template.name}"?`)) {
            await createDispatchTemplate({
                name: template.name + ' (Copy)',
                description: template.description || '',
                content: template.content,
                editorType: t.editorType || 'RICH_TEXT'
            });
            router.refresh();
        }
    };

    return (
        <Card>
            <div className="flex justify-between items-center" style={{ marginBottom: '1.5rem' }}>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 600 }}>Cấu hình Mẫu Công Văn - Thông Báo</h2>
                <Button onClick={() => openModal()} className="gap-2">
                    <Plus size={18} /> Thêm mẫu công văn
                </Button>
            </div>

            <Table>
                <thead>
                    <tr>
                        <th>Tên Mẫu</th>
                        <th>Mô tả</th>
                        <th>Ngày tạo</th>
                        <th style={{ width: '100px' }}>Thao tác</th>
                    </tr>
                </thead>
                <tbody>
                    {paginatedItems.length === 0 ? (
                        <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Chưa có mẫu nào</td></tr>
                    ) : paginatedItems.map(template => (
                        <tr key={template.id}>
                            <td style={{ fontWeight: 500 }}>{template.name}</td>
                            <td style={{ color: 'var(--text-muted)' }}>{template.description || '-'}</td>
                            <td style={{ color: 'var(--text-muted)' }} suppressHydrationWarning>{formatDate(new Date(template.createdAt))}</td>
                            <td>
                                <div className="flex gap-2">
                                    <button onClick={() => openModal(template)} style={{ color: 'var(--text-muted)' }} title="Sửa">
                                        <Edit size={18} />
                                    </button>
                                    <button onClick={() => handleCopy(template)} style={{ color: 'var(--success, #16a34a)' }} title="Sao chép">
                                        <Copy size={18} />
                                    </button>
                                    <button onClick={() => handleDelete(template.id)} style={{ color: 'var(--danger)' }} title="Xóa">
                                        <Trash2 size={18} />
                                    </button>
                                </div>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </Table>
            <Pagination {...paginationProps} pageSizeOptions={[15, 25, 50, 100]} />

            <Modal isOpen={isModalOpen} onClose={closeModal} title={editingId ? 'Sửa mẫu công văn' : 'Thêm mẫu công văn'} maxWidth={formData.editorType === 'DRAG_DROP' ? '1400px' : '1000px'}>
                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                    <Input
                        label="Tên mẫu công văn *"
                        required
                        value={formData.name}
                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                    />
                    <Input
                        label="Mô tả ngắn gọn"
                        value={formData.description}
                        onChange={e => setFormData({ ...formData, description: e.target.value })}
                    />
                    <div className="flex flex-col gap-2">
                        <label style={{ fontWeight: 500, fontSize: '0.875rem' }}>Nội dung mẫu công văn *</label>
                        <TemplateVariablesGuide />
                        <div className="flex gap-4 mb-2">
                            <button
                                type="button"
                                onClick={() => setFormData({ ...formData, editorType: 'RICH_TEXT' })}
                                style={{
                                    flex: 1, padding: '0.75rem', borderRadius: '8px', border: '1px solid',
                                    borderColor: formData.editorType === 'RICH_TEXT' ? 'var(--primary)' : 'var(--border)',
                                    background: formData.editorType === 'RICH_TEXT' ? 'rgba(79, 70, 229, 0.05)' : '#fff',
                                    color: formData.editorType === 'RICH_TEXT' ? 'var(--primary)' : 'var(--text-main)',
                                    fontWeight: formData.editorType === 'RICH_TEXT' ? 600 : 400,
                                    transition: 'all 0.2s'
                                }}
                            >
                                Trình soạn thảo cơ bản (Rich Text)
                            </button>
                            <button
                                type="button"
                                onClick={() => setFormData({ ...formData, editorType: 'DRAG_DROP' })}
                                style={{
                                    flex: 1, padding: '0.75rem', borderRadius: '8px', border: '1px solid',
                                    borderColor: formData.editorType === 'DRAG_DROP' ? 'var(--primary)' : 'var(--border)',
                                    background: formData.editorType === 'DRAG_DROP' ? 'rgba(79, 70, 229, 0.05)' : '#fff',
                                    color: formData.editorType === 'DRAG_DROP' ? 'var(--primary)' : 'var(--text-main)',
                                    fontWeight: formData.editorType === 'DRAG_DROP' ? 600 : 400,
                                    transition: 'all 0.2s'
                                }}
                            >
                                ⚡ Thiết kế mẫu Kéo & Thả (Pro)
                            </button>
                        </div>

                        {formData.editorType === 'RICH_TEXT' ? (
                            <RichTextEditor
                                value={formData.content}
                                onChange={val => setFormData({ ...formData, content: val })}
                                placeholder="CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM..."
                            />
                        ) : (
                            <TemplateBuilder
                                initialHtml={formData.content}
                                onChange={(html, css) => {
                                    // Combine HTML and CSS into one string for storage
                                    const combined = `<style>${css}</style>${html}`;
                                    setFormData(prev => ({ ...prev, content: combined }));
                                }}
                            />
                        )}
                    </div>
                    <div className="flex gap-2" style={{ marginTop: '1rem', justifyContent: 'flex-end' }}>
                        <Button type="button" variant="secondary" onClick={closeModal}>Hủy</Button>
                        <Button type="submit">Lưu lại</Button>
                    </div>
                </form>
            </Modal>
        </Card>
    );
}
