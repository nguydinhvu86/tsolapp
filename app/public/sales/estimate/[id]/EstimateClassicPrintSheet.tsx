import React from 'react';
import { formatDate, formatTaxRate, computeMainItemNumbers } from '@/lib/utils/formatters';
import { numberToVietnameseWords } from '@/lib/utils/vietnamese-number';
import { Watermark } from '@/app/components/ui/Watermark';
import { buildDocumentBankQr } from '@/lib/bank-qr';

interface EstimateClassicPrintSheetProps {
    estimate: any;
    settingsMap: Record<string, string>;
    compName: string;
    compAddress: string;
    compLogo: string | null;
    compTax: string;
    recipientName: string;
    recipientAddress: string;
    recipientPhone: string;
    ownerName: string;
}

const formatMoney = (amount: number) =>
    new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency: 'VND',
        maximumFractionDigits: 0,
        minimumFractionDigits: 0,
    }).format(Math.round(amount || 0));

const STATUS_LABELS: Record<string, string> = {
    DRAFT: 'Bản Dự Thảo',
    SENT: 'Đã Gửi KH',
    ACCEPTED: 'Đã Phê Duyệt',
    REJECTED: 'Từ Chối',
    EXPIRED: 'Hết Hiệu Lực',
};

/**
 * Exact formal Vietnamese A4 Times New Roman print/PDF format (matching standard corporate output).
 * Hidden on screen inside `.a4-print-template-host`, revealed automatically for `@media print` and `html2pdf`.
 */
export function EstimateClassicPrintSheet({
    estimate,
    settingsMap,
    compName,
    compAddress,
    compLogo,
    compTax,
    recipientName,
    recipientAddress,
    recipientPhone,
    ownerName,
}: EstimateClassicPrintSheetProps) {
    const isLandscape = estimate.templateType === 'PROJECT_BREAKDOWN';
    const amountInWords = numberToVietnameseWords(estimate.totalAmount || 0);

    return (
        <div className="a4-print-template-host" aria-hidden="true">
            <div
                className="a4-document"
                data-orientation={isLandscape ? 'landscape' : 'portrait'}
                data-print-font="serif"
                style={{
                    position: 'relative',
                    width: '100%',
                    maxWidth: isLandscape ? '1122px' : '800px',
                    backgroundColor: '#ffffff',
                    color: '#000000',
                    colorScheme: 'light',
                    padding: '10mm 12mm',
                    fontFamily: '"Times New Roman", Times, serif',
                    textRendering: 'geometricPrecision',
                    WebkitFontSmoothing: 'antialiased',
                }}
            >
                <Watermark settings={settingsMap} documentType="SALES_ESTIMATE" />

                <div style={{ position: 'relative', zIndex: 2 }}>
                    {/* Header: Company Info Left + Large Logo Right */}
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            borderBottom: '2px solid #1e293b',
                            paddingBottom: '0.9rem',
                            marginBottom: '1.15rem',
                        }}
                    >
                        <div style={{ flex: 1 }}>
                            <h2
                                style={{
                                    fontSize: '1.25rem',
                                    fontWeight: 700,
                                    margin: '0 0 0.4rem 0',
                                    textTransform: 'uppercase',
                                    color: '#000000',
                                    fontFamily: '"Times New Roman", Times, serif',
                                }}
                            >
                                {compName}
                            </h2>
                            <div style={{ fontSize: '0.875rem', lineHeight: '1.5', color: '#111827' }}>
                                {compAddress && (
                                    <div>
                                        <strong>Địa chỉ:</strong> {compAddress}
                                    </div>
                                )}
                                {settingsMap['COMPANY_PHONE'] && (
                                    <div>
                                        <strong>Điện thoại:</strong> {settingsMap['COMPANY_PHONE']}
                                    </div>
                                )}
                                {settingsMap['COMPANY_EMAIL'] && (
                                    <div>
                                        <strong>Email:</strong> {settingsMap['COMPANY_EMAIL']}
                                    </div>
                                )}
                                {compTax && (
                                    <div>
                                        <strong>Mã số thuế:</strong> {compTax}
                                    </div>
                                )}
                            </div>
                        </div>
                        {compLogo && (
                            <div style={{ marginLeft: '2rem' }}>
                                <img
                                    src={compLogo}
                                    alt="Logo"
                                    style={{ maxHeight: '82px', maxWidth: '220px', objectFit: 'contain' }}
                                />
                            </div>
                        )}
                    </div>

                    {/* Centered Classic Title */}
                    <div style={{ textAlign: 'center', marginBottom: '1.35rem' }}>
                        <h1
                            style={{
                                fontSize: '1.75rem',
                                fontWeight: 800,
                                margin: '0 0 0.4rem 0',
                                color: '#000000',
                                fontFamily: '"Times New Roman", Times, serif',
                            }}
                        >
                            BẢNG BÁO GIÁ
                        </h1>
                        <i style={{ fontSize: '0.95rem', color: '#1f2937' }}>
                            Số: {estimate.code} | Ngày: {formatDate(estimate.date)}
                        </i>
                    </div>

                    {/* Customer & Terms Info */}
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            marginBottom: '1.15rem',
                            fontSize: '0.94rem',
                            lineHeight: '1.55',
                            color: '#000000',
                        }}
                    >
                        <div style={{ flex: 1, paddingRight: '1.25rem' }}>
                            <h3
                                style={{
                                    fontSize: '0.95rem',
                                    fontWeight: 700,
                                    borderBottom: '1px solid #e2e8f0',
                                    display: 'inline-block',
                                    paddingBottom: '0.2rem',
                                    marginBottom: '0.6rem',
                                    color: '#000000',
                                    fontFamily: '"Times New Roman", Times, serif',
                                }}
                            >
                                THÔNG TIN KHÁCH HÀNG
                            </h3>
                            <div>
                                <strong>Tên khách hàng:</strong> {recipientName}
                            </div>
                            {recipientAddress && (
                                <div>
                                    <strong>Địa chỉ:</strong> {recipientAddress}
                                </div>
                            )}
                            {recipientPhone && (
                                <div>
                                    <strong>Điện thoại:</strong> {recipientPhone}
                                </div>
                            )}
                        </div>
                        <div style={{ flex: 1, paddingLeft: '1.25rem', textAlign: 'right' }}>
                            <h3
                                style={{
                                    fontSize: '0.95rem',
                                    fontWeight: 700,
                                    borderBottom: '1px solid #e2e8f0',
                                    display: 'inline-block',
                                    paddingBottom: '0.2rem',
                                    marginBottom: '0.6rem',
                                    color: '#000000',
                                    fontFamily: '"Times New Roman", Times, serif',
                                }}
                            >
                                ĐIỀU KIỆN BÁO GIÁ
                            </h3>
                            <div>
                                <strong>Hiệu lực đến:</strong> {formatDate(estimate.validUntil) || '---'}
                            </div>
                            <div>
                                <strong>Người lập:</strong> {ownerName}
                            </div>
                            <div>
                                <strong>Trạng thái:</strong> {STATUS_LABELS[estimate.status] || estimate.status}
                            </div>
                        </div>
                    </div>

                    {/* Items Table (Exact Full-Border Classic Format) */}
                    {estimate.templateType === 'PROJECT_BREAKDOWN'
                        ? (() => {
                              let sumVatTu = 0;
                              let sumNhanCong = 0;
                              estimate.items?.forEach((item: any) => {
                                  sumVatTu += (item.quantity || 0) * (item.unitPrice || 0);
                                  sumNhanCong += (item.quantity || 0) * (item.laborPrice || 0);
                              });
                              return (
                                  <table
                                      style={{
                                          width: '100%',
                                          borderCollapse: 'collapse',
                                          marginBottom: '1rem',
                                          fontSize: '0.92rem',
                                          color: '#000000',
                                      }}
                                  >
                                      <thead>
                                          <tr style={{ backgroundColor: '#f1f5f9' }}>
                                              <th style={{ border: '1px solid #94a3b8', padding: '9px 4px', textAlign: 'center' }}>S.Ảnh</th>
                                              <th style={{ border: '1px solid #94a3b8', padding: '9px 6px', textAlign: 'left' }}>Sản Phẩm</th>
                                              <th style={{ border: '1px solid #94a3b8', padding: '9px 4px', textAlign: 'center' }}>Hãng SX</th>
                                              <th style={{ border: '1px solid #94a3b8', padding: '9px 4px', textAlign: 'center' }}>Bảo Hành</th>
                                              <th style={{ border: '1px solid #94a3b8', padding: '9px 4px', textAlign: 'center' }}>SL</th>
                                              <th style={{ border: '1px solid #94a3b8', padding: '9px 6px', textAlign: 'right', whiteSpace: 'nowrap' }}>Đ.Giá V.Tư</th>
                                              <th style={{ border: '1px solid #94a3b8', padding: '9px 6px', textAlign: 'right', whiteSpace: 'nowrap' }}>Đ.Giá N.Công</th>
                                              <th style={{ border: '1px solid #94a3b8', padding: '9px 6px', textAlign: 'right', whiteSpace: 'nowrap' }}>Tiền V.Tư</th>
                                              <th style={{ border: '1px solid #94a3b8', padding: '9px 6px', textAlign: 'right', whiteSpace: 'nowrap' }}>Tiền N.Công</th>
                                          </tr>
                                      </thead>
                                      <tbody>
                                          {estimate.items?.map((item: any) => {
                                              const tienVatTu = (item.quantity || 0) * (item.unitPrice || 0);
                                              const tienNhanCong = (item.quantity || 0) * (item.laborPrice || 0);
                                              return (
                                                  <tr key={item.id} style={{ backgroundColor: item.isSubItem ? '#f8fafc' : 'transparent' }}>
                                                      <td style={{ border: '1px solid #94a3b8', padding: '8px 4px', textAlign: 'center' }}>
                                                          {item.imageUrl ? (
                                                              <img src={item.imageUrl} alt="img" style={{ maxWidth: '40px', maxHeight: '40px', objectFit: 'contain' }} />
                                                          ) : (
                                                              '-'
                                                          )}
                                                      </td>
                                                      <td style={{ border: '1px solid #94a3b8', padding: '8px 6px', paddingLeft: item.isSubItem ? '26px' : '8px' }}>
                                                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                                                              {item.isSubItem && <span style={{ color: '#94a3b8' }}>↳</span>}
                                                              <div>
                                                                  <strong style={{ display: 'block', color: item.isSubItem ? '#475569' : '#0f172a' }}>
                                                                      {item.customName || item.product?.name || 'Sản phẩm tự do'}
                                                                  </strong>
                                                                  {item.description && (
                                                                      <span style={{ fontSize: '0.8rem', color: '#374151', whiteSpace: 'pre-line', display: 'block', marginTop: '2px' }}>
                                                                          {item.description}
                                                                      </span>
                                                                  )}
                                                              </div>
                                                          </div>
                                                      </td>
                                                      <td style={{ border: '1px solid #94a3b8', padding: '8px 4px', textAlign: 'center' }}>{item.manufacture || '-'}</td>
                                                      <td style={{ border: '1px solid #94a3b8', padding: '8px 4px', textAlign: 'center' }}>{item.warranty || '-'}</td>
                                                      <td style={{ border: '1px solid #94a3b8', padding: '8px 4px', textAlign: 'center' }}>
                                                          {item.quantity} {item.unit || item.product?.unit || ''}
                                                      </td>
                                                      <td style={{ border: '1px solid #94a3b8', padding: '8px 6px', textAlign: 'right', whiteSpace: 'nowrap' }}>{formatMoney(item.unitPrice)}</td>
                                                      <td style={{ border: '1px solid #94a3b8', padding: '8px 6px', textAlign: 'right', whiteSpace: 'nowrap' }}>{formatMoney(item.laborPrice || 0)}</td>
                                                      <td style={{ border: '1px solid #94a3b8', padding: '8px 6px', textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap' }}>{formatMoney(tienVatTu)}</td>
                                                      <td style={{ border: '1px solid #94a3b8', padding: '8px 6px', textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap' }}>{formatMoney(tienNhanCong)}</td>
                                                  </tr>
                                              );
                                          })}
                                      </tbody>
                                      <tfoot>
                                          <tr>
                                              <td colSpan={7} style={{ border: '1px solid #94a3b8', padding: '9px 14px', textAlign: 'right', fontWeight: 600 }}>Tổng Cộng Vật Tư:</td>
                                              <td colSpan={2} style={{ border: '1px solid #94a3b8', padding: '9px 8px', textAlign: 'right', fontWeight: 600, color: '#111827' }}>{formatMoney(sumVatTu)}</td>
                                          </tr>
                                          <tr>
                                              <td colSpan={7} style={{ border: '1px solid #94a3b8', padding: '9px 14px', textAlign: 'right', fontWeight: 600 }}>Tổng Cộng Nhân Công:</td>
                                              <td colSpan={2} style={{ border: '1px solid #94a3b8', padding: '9px 8px', textAlign: 'right', fontWeight: 600, color: '#111827' }}>{formatMoney(sumNhanCong)}</td>
                                          </tr>
                                          <tr>
                                              <td colSpan={7} style={{ border: '1px solid #94a3b8', padding: '9px 14px', textAlign: 'right', fontWeight: 600 }}>VAT Tax:</td>
                                              <td colSpan={2} style={{ border: '1px solid #94a3b8', padding: '9px 8px', textAlign: 'right', fontWeight: 600, color: '#111827' }}>{formatMoney(estimate.taxAmount || 0)}</td>
                                          </tr>
                                          <tr>
                                              <td colSpan={7} style={{ border: '1px solid #94a3b8', padding: '10px 14px', textAlign: 'right', fontWeight: 700, fontSize: '1.05rem' }}>TỔNG CỘNG:</td>
                                              <td colSpan={2} style={{ border: '1px solid #94a3b8', padding: '10px 8px', textAlign: 'right', fontWeight: 800, fontSize: '1.05rem', color: '#000000' }}>{formatMoney(estimate.totalAmount)}</td>
                                          </tr>
                                      </tfoot>
                                  </table>
                              );
                          })()
                        : estimate.templateType === 'WITH_IMAGES' ? (
                              <table
                                  style={{
                                      width: '100%',
                                      borderCollapse: 'collapse',
                                      marginBottom: '1rem',
                                      fontSize: '0.95rem',
                                      color: '#000000',
                                  }}
                              >
                                  <thead>
                                      <tr style={{ backgroundColor: '#f1f5f9' }}>
                                          <th style={{ border: '1px solid #94a3b8', padding: '10px 6px', textAlign: 'center', width: '7%' }}>S.Ảnh</th>
                                          <th style={{ border: '1px solid #94a3b8', padding: '10px 6px', textAlign: 'left', width: '38%' }}>Sản Phẩm</th>
                                          <th style={{ border: '1px solid #94a3b8', padding: '10px 6px', textAlign: 'center', width: '10%' }}>Xuất Xứ</th>
                                          <th style={{ border: '1px solid #94a3b8', padding: '10px 6px', textAlign: 'center', width: '10%' }}>Bảo Hành</th>
                                          <th style={{ border: '1px solid #94a3b8', padding: '10px 6px', textAlign: 'center', width: '6%' }}>SL</th>
                                          <th style={{ border: '1px solid #94a3b8', padding: '10px 6px', textAlign: 'right', width: '10%', whiteSpace: 'nowrap' }}>Đơn Giá</th>
                                          <th style={{ border: '1px solid #94a3b8', padding: '10px 6px', textAlign: 'center', width: '5%' }}>Thuế</th>
                                          <th style={{ border: '1px solid #94a3b8', padding: '10px 6px', textAlign: 'right', width: '14%', whiteSpace: 'nowrap' }}>Thành Tiền</th>
                                      </tr>
                                  </thead>
                                  <tbody>
                                      {estimate.items?.map((item: any) => (
                                          <tr key={item.id} style={{ backgroundColor: item.isSubItem ? '#f8fafc' : 'transparent' }}>
                                              <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'center' }}>
                                                  {item.imageUrl ? (
                                                      <img src={item.imageUrl} alt="img" style={{ maxWidth: '40px', maxHeight: '40px', objectFit: 'contain' }} />
                                                  ) : (
                                                      '-'
                                                  )}
                                              </td>
                                              <td style={{ border: '1px solid #94a3b8', padding: '8px', paddingLeft: item.isSubItem ? '26px' : '8px' }}>
                                                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                                                      {item.isSubItem && <span style={{ color: '#94a3b8' }}>↳</span>}
                                                      <div>
                                                          <strong style={{ display: 'block', color: item.isSubItem ? '#475569' : '#0f172a' }}>
                                                              {item.customName || item.product?.name || 'Sản phẩm tự do'}
                                                          </strong>
                                                          {item.product?.sku && (
                                                              <span style={{ fontSize: '0.8rem', color: '#374151', display: 'block', marginTop: '2px' }}>
                                                                  SKU: {item.product.sku}
                                                              </span>
                                                          )}
                                                          {item.manufacture && (
                                                              <span style={{ fontSize: '0.8rem', color: '#374151', display: 'block' }}>
                                                                  Hãng: {item.manufacture}
                                                              </span>
                                                          )}
                                                          {item.description && (
                                                              <span style={{ fontSize: '0.8rem', color: '#374151', whiteSpace: 'pre-line', display: 'block', marginTop: '2px' }}>
                                                                  {item.description}
                                                              </span>
                                                          )}
                                                      </div>
                                                  </div>
                                              </td>
                                              <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'center' }}>{item.origin || '-'}</td>
                                              <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'center' }}>{item.warranty || '-'}</td>
                                              <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'center' }}>
                                                  {item.quantity} {item.unit || item.product?.unit || ''}
                                              </td>
                                              <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'right', whiteSpace: 'nowrap' }}>{formatMoney(item.unitPrice)}</td>
                                              <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'center', fontWeight: item.taxRate === -1 ? 700 : 400 }}>{formatTaxRate(item.taxRate)}</td>
                                              <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap' }}>{formatMoney(item.totalPrice)}</td>
                                          </tr>
                                      ))}
                                  </tbody>
                                  <tfoot>
                                      <tr>
                                          <td colSpan={7} style={{ border: '1px solid #94a3b8', padding: '10px 16px', textAlign: 'right', fontWeight: 600 }}>Tổng tiền trước thuế:</td>
                                          <td style={{ border: '1px solid #94a3b8', padding: '10px 8px', textAlign: 'right', fontWeight: 600, color: '#111827', whiteSpace: 'nowrap' }}>{formatMoney(estimate.subTotal || 0)}</td>
                                      </tr>
                                      <tr>
                                          <td colSpan={7} style={{ border: '1px solid #94a3b8', padding: '10px 16px', textAlign: 'right', fontWeight: 600 }}>Tổng tiền thuế:</td>
                                          <td style={{ border: '1px solid #94a3b8', padding: '10px 8px', textAlign: 'right', fontWeight: 600, color: '#111827', whiteSpace: 'nowrap' }}>{formatMoney(estimate.taxAmount || 0)}</td>
                                      </tr>
                                      <tr>
                                          <td colSpan={7} style={{ border: '1px solid #94a3b8', padding: '10px 16px', textAlign: 'right', fontWeight: 700, fontSize: '1.05rem' }}>TỔNG CỘNG:</td>
                                          <td style={{ border: '1px solid #94a3b8', padding: '10px 8px', textAlign: 'right', fontWeight: 800, fontSize: '1.05rem', color: '#000000', whiteSpace: 'nowrap' }}>{formatMoney(estimate.totalAmount)}</td>
                                      </tr>
                                  </tfoot>
                              </table>
                          ) : (
                              <table
                                  style={{
                                      width: '100%',
                                      borderCollapse: 'collapse',
                                      marginBottom: '1rem',
                                      fontSize: '0.95rem',
                                      color: '#000000',
                                  }}
                              >
                                  <thead>
                                      <tr style={{ backgroundColor: '#f1f5f9' }}>
                                          <th style={{ border: '1px solid #94a3b8', padding: '10px 6px', textAlign: 'center', width: '6%' }}>STT</th>
                                          <th style={{ border: '1px solid #94a3b8', padding: '10px 8px', textAlign: 'left', width: estimate.templateType === 'DETAILED' ? '35%' : '53%' }}>Sản Phẩm / Dịch Vụ</th>
                                          {estimate.templateType === 'DETAILED' && (
                                              <>
                                                  <th style={{ border: '1px solid #94a3b8', padding: '10px 6px', textAlign: 'center', width: '9%' }}>Bảo Hành</th>
                                                  <th style={{ border: '1px solid #94a3b8', padding: '10px 6px', textAlign: 'center', width: '9%' }}>Hãng SX</th>
                                              </>
                                          )}
                                          <th style={{ border: '1px solid #94a3b8', padding: '10px 6px', textAlign: 'center', width: '8%' }}>SL</th>
                                          <th style={{ border: '1px solid #94a3b8', padding: '10px 8px', textAlign: 'right', width: '12%', whiteSpace: 'nowrap' }}>Đơn Giá</th>
                                          <th style={{ border: '1px solid #94a3b8', padding: '10px 6px', textAlign: 'center', width: '7%' }}>Thuế</th>
                                          <th style={{ border: '1px solid #94a3b8', padding: '10px 8px', textAlign: 'right', width: '14%', whiteSpace: 'nowrap' }}>Thành Tiền</th>
                                      </tr>
                                  </thead>
                                  <tbody>
                                      {(() => {
                                          const mainItemNumbers = computeMainItemNumbers(estimate.items);
                                          return estimate.items?.map((item: any, index: number) => (
                                              <tr key={item.id} style={{ backgroundColor: item.isSubItem ? '#f8fafc' : 'transparent' }}>
                                                  <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'center' }}>
                                                      {item.isSubItem ? '-' : mainItemNumbers[index]}
                                                  </td>
                                              <td style={{ border: '1px solid #94a3b8', padding: '8px', paddingLeft: item.isSubItem ? '26px' : '8px' }}>
                                                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                                                      {item.isSubItem && <span style={{ color: '#94a3b8' }}>↳</span>}
                                                      <div>
                                                          <strong style={{ display: 'block', color: item.isSubItem ? '#475569' : '#0f172a' }}>
                                                              {item.customName || item.product?.name || 'Sản phẩm tự do'}
                                                          </strong>
                                                          {item.product?.sku && (
                                                              <span style={{ fontSize: '0.82rem', color: '#374151', display: 'block', marginTop: '2px' }}>
                                                                  SKU: {item.product.sku}
                                                              </span>
                                                          )}
                                                          {item.description && (
                                                              <span style={{ fontSize: '0.82rem', color: '#374151', whiteSpace: 'pre-line', display: 'block', marginTop: '2px' }}>
                                                                  {item.description}
                                                              </span>
                                                          )}
                                                      </div>
                                                  </div>
                                              </td>
                                              {estimate.templateType === 'DETAILED' && (
                                                  <>
                                                      <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'center' }}>{item.warranty || ''}</td>
                                                      <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'center' }}>{item.manufacture || ''}</td>
                                                  </>
                                              )}
                                              <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'center' }}>
                                                  {item.quantity} {item.product?.unit || item.unit || ''}
                                              </td>
                                              <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                  {formatMoney(item.unitPrice)}
                                              </td>
                                              <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'center', fontWeight: item.taxRate === -1 ? 700 : 400 }}>
                                                  {formatTaxRate(item.taxRate)}
                                              </td>
                                              <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                                  {formatMoney(item.totalPrice)}
                                              </td>
                                              </tr>
                                          ));
                                      })()}
                                  </tbody>
                                  <tfoot>
                                      <tr>
                                          <td colSpan={estimate.templateType === 'DETAILED' ? 7 : 5} style={{ border: '1px solid #94a3b8', padding: '10px 16px', textAlign: 'right', fontWeight: 600 }}>Tổng tiền trước thuế:</td>
                                          <td style={{ border: '1px solid #94a3b8', padding: '10px 8px', textAlign: 'right', fontWeight: 600, color: '#111827', whiteSpace: 'nowrap' }}>{formatMoney(estimate.subTotal || 0)}</td>
                                      </tr>
                                      <tr>
                                          <td colSpan={estimate.templateType === 'DETAILED' ? 7 : 5} style={{ border: '1px solid #94a3b8', padding: '10px 16px', textAlign: 'right', fontWeight: 600 }}>Tổng tiền thuế:</td>
                                          <td style={{ border: '1px solid #94a3b8', padding: '10px 8px', textAlign: 'right', fontWeight: 600, color: '#111827', whiteSpace: 'nowrap' }}>{formatMoney(estimate.taxAmount || 0)}</td>
                                      </tr>
                                      <tr>
                                          <td colSpan={estimate.templateType === 'DETAILED' ? 7 : 5} style={{ border: '1px solid #94a3b8', padding: '10px 16px', textAlign: 'right', fontWeight: 700, fontSize: '1.05rem' }}>TỔNG CỘNG:</td>
                                          <td style={{ border: '1px solid #94a3b8', padding: '10px 8px', textAlign: 'right', fontWeight: 800, fontSize: '1.05rem', color: '#000000', whiteSpace: 'nowrap' }}>{formatMoney(estimate.totalAmount)}</td>
                                      </tr>
                                  </tfoot>
                              </table>
                          )}

                    {/* Amount In Words */}
                    <div style={{ fontSize: '0.9rem', fontStyle: 'italic', color: '#111827', marginBottom: '1rem' }}>
                        <strong>Bằng chữ:</strong> {amountInWords}
                    </div>

                    {/* Notes */}
                    {estimate.notes && estimate.notes.trim() && (
                        <div className="no-break pdf-keep-together" style={{ marginBottom: '1rem', breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                            <h4 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 0.35rem 0', color: '#000000', fontFamily: '"Times New Roman", Times, serif' }}>
                                Ghi chú:
                            </h4>
                            <div
                                style={{
                                    fontSize: '0.9rem',
                                    whiteSpace: 'pre-line',
                                    fontStyle: 'italic',
                                    padding: '9px 13px',
                                    backgroundColor: '#f8fafc',
                                    borderLeft: '4px solid #94a3b8',
                                    color: '#111827',
                                    wordBreak: 'break-word',
                                }}
                            >
                                {estimate.notes}
                            </div>
                        </div>
                    )}

                    {/* Bank Info + Optional Right-side Company QR */}
                    {(() => {
                        const hasText = settingsMap['BANK_INFO_ENABLED'] === 'true' && Boolean(settingsMap['BANK_INFO_CONTENT']?.trim());
                        const companyQr = buildDocumentBankQr(settingsMap, {
                            memo: estimate.code,
                            template: 'qr_only',
                        });
                        if (!hasText && !companyQr) return null;
                        return (
                            <div className="no-break pdf-keep-together" style={{ marginBottom: '1.15rem', breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                                <h4 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 0.35rem 0', color: '#000000', textTransform: 'uppercase', fontFamily: '"Times New Roman", Times, serif' }}>
                                    Thông Tin Thanh Toán Và Chuyển Khoản:
                                </h4>
                                <div
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '16px',
                                        fontSize: '0.88rem',
                                        lineHeight: '1.55',
                                        padding: '10px 14px',
                                        backgroundColor: '#f8fafc',
                                        border: '1px solid #e2e8f0',
                                        borderLeft: '4px solid #0284c7',
                                        borderRadius: '4px',
                                        color: '#111827',
                                    }}
                                >
                                    <div style={{ flex: 1, minWidth: 0, whiteSpace: 'pre-line', wordBreak: 'break-word' }}>
                                        {hasText ? (
                                            settingsMap['BANK_INFO_CONTENT']
                                        ) : companyQr ? (
                                            <div>
                                                <div><strong>Ngân hàng:</strong> {companyQr.bankName}</div>
                                                <div><strong>Số tài khoản:</strong> {companyQr.accountNumber}</div>
                                                {companyQr.accountName && <div><strong>Chủ tài khoản:</strong> {companyQr.accountName}</div>}
                                            </div>
                                        ) : null}
                                    </div>
                                    {companyQr?.qrUrl && (
                                        <div
                                            style={{
                                                flexShrink: 0,
                                                textAlign: 'center',
                                                backgroundColor: '#ffffff',
                                                border: '1px solid #cbd5e1',
                                                borderRadius: '6px',
                                                padding: '6px',
                                            }}
                                        >
                                            <img
                                                src={companyQr.qrUrl}
                                                alt="QR Thanh toán"
                                                style={{ width: '96px', height: '96px', objectFit: 'contain', display: 'block', margin: '0 auto' }}
                                                crossOrigin="anonymous"
                                            />
                                            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                                                Quét QR thanh toán
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })()}

                    {/* Classic Signatures (table layout + atomic block wrapper prevents vertical page-break slicing) */}
                    <div
                        className="no-break pdf-keep-together"
                        style={{
                            display: 'block',
                            width: '100%',
                            marginTop: '1.25rem',
                            paddingBottom: '12px',
                            breakInside: 'avoid',
                            pageBreakInside: 'avoid',
                        }}
                    >
                        <div
                            style={{
                                display: 'table',
                                width: '100%',
                                tableLayout: 'fixed',
                                textAlign: 'center',
                            }}
                        >
                            <div style={{ display: 'table-cell', width: '50%', verticalAlign: 'top', padding: '0 14px' }}>
                                <strong style={{ display: 'block', fontSize: '0.95rem', color: '#000000' }}>
                                    ĐẠI DIỆN KHÁCH HÀNG
                                </strong>
                                <i style={{ display: 'block', fontSize: '0.84rem', color: '#374151', marginTop: '2px' }}>(Ký tên)</i>
                                <div style={{ minHeight: '66px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '6px 0' }}>
                                    {estimate.customerSignature && (
                                        <img
                                            src={estimate.customerSignature}
                                            alt="Chữ ký khách hàng"
                                            style={{ maxHeight: '62px', maxWidth: '170px', objectFit: 'contain' }}
                                        />
                                    )}
                                </div>
                                {recipientName !== '---' && (
                                    <strong
                                        style={{
                                            display: 'block',
                                            fontSize: '0.88rem',
                                            lineHeight: 1.4,
                                            color: '#000000',
                                            wordBreak: 'break-word',
                                            overflowWrap: 'break-word',
                                        }}
                                    >
                                        {recipientName}
                                    </strong>
                                )}
                            </div>
                            <div style={{ display: 'table-cell', width: '50%', verticalAlign: 'top', padding: '0 14px' }}>
                                <strong style={{ display: 'block', fontSize: '0.95rem', color: '#000000' }}>
                                    NGƯỜI LẬP BÁO GIÁ
                                </strong>
                                <i style={{ display: 'block', fontSize: '0.84rem', color: '#374151', marginTop: '2px' }}>(Ký tên)</i>
                                <div style={{ minHeight: '66px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '6px 0' }}>
                                    {estimate.companySignature && (
                                        <img
                                            src={estimate.companySignature}
                                            alt="Chữ ký công ty"
                                            style={{ maxHeight: '62px', maxWidth: '170px', objectFit: 'contain' }}
                                        />
                                    )}
                                </div>
                                {ownerName !== '---' && (
                                    <strong
                                        style={{
                                            display: 'block',
                                            fontSize: '0.88rem',
                                            lineHeight: 1.4,
                                            color: '#000000',
                                            wordBreak: 'break-word',
                                            overflowWrap: 'break-word',
                                        }}
                                    >
                                        {ownerName}
                                    </strong>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
