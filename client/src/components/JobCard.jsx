import React from 'react';
import {normalizeUsEligible} from '../utils/jobNormalization';

const JobCard = React.memo(({
    job,
    isSelected,
    onSelect,
    onDelete,
    onApply,
    getMsgIdColor,
    onToggleBookmark,
    getDateGradationColor,
    getPlatformColor,
}) => {
    const hasAppliedRole = Boolean(job.appliedRoleBefore ?? job.appliedBefore);
    const hasAppliedCompany = Boolean(job.appliedCompanyBefore);

    const usEligibleStatus = normalizeUsEligible(job.us_eligible);
    const usEligibleLabel =
        usEligibleStatus === 'yes' ? 'Yes' : usEligibleStatus === 'no' ? 'No' : 'N/A';

    return (
        <div
            onClick={() => onSelect(job)}
            className={`rounded-lg p-4 cursor-pointer transition-colors duration-200 text-xs text-left shadow-sm ${
                isSelected
                    ? 'border-2 border-blue-600 bg-blue-50'
                    : 'border border-gray-200 bg-white hover:border-gray-300'
            }`}
        >
            {/* Top row: IDs and Actions */}
            <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex flex-col gap-1 text-[8px] text-gray-400 leading-tight">
                    <span className="text-[8px]">JobID: {job._id}</span>
                    <span
                        className="text-[8px] px-1.5 py-0.5 rounded inline-block w-fit"
                        style={{ backgroundColor: getMsgIdColor(job.message_id) }}
                    >
                        MsgId: {job.message_id || 'N/A'}
                    </span>
                </div>

                <div className="flex flex-col items-end gap-2 shrink-0">
                    <div className="flex items-center gap-1.5">
                        {/* Bookmark / Save Button */}
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                onToggleBookmark(job._id, job.isSaved);
                            }}
                            className={`text-[22px] bg-transparent cursor-pointer border-none transition-colors ${
                                job.isSaved
                                    ? 'text-amber-500 hover:text-amber-600'
                                    : 'text-gray-300 hover:text-gray-400'
                            }`}
                            title={job.isSaved ? 'Unsave job' : 'Save job'}
                        >
                            {job.isSaved ? '★' : '☆'}
                        </button>

                        {/* Single listing delete */}
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                onDelete(job._id, 'single');
                            }}
                            title="Delete this single listing"
                            className="rounded text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200 px-1.5 py-0.5 hover:bg-red-100 cursor-pointer"
                        >
                            🗑️ x1
                        </button>

                        {/* Whole series delete (matching title + company) */}
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                onDelete(job._id, 'series');
                            }}
                            title="Delete all listings with matching title and company"
                            className="rounded text-[10px] font-semibold bg-red-100 text-red-800 border border-red-300 px-1.5 py-0.5 hover:bg-red-200 cursor-pointer"
                        >
                            🗑️ All
                        </button>
                    </div>

                    {job.status === 'Applied' ? (
                        <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                            Applied ✓
                        </span>
                    ) : (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                onApply(job._id);
                            }}
                            className="rounded text-xs bg-blue-600 text-white border border-emerald-200 px-2 py-0.5 hover:bg-emerald-700 cursor-pointer"
                        >
                            Apply
                        </button>
                    )}
                </div>
            </div>

            {/* Title and Date Gradation Badge */}
            <div className="text-center mb-2">
                {hasAppliedRole && (
                    <div className="text-left mb-1">
                        <span
                            className="inline-block text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-300 px-1.5 py-0.5 rounded"
                            title="You have applied to this exact role and company before"
                        >
                            AB-Role ⚠️
                        </span>
                    </div>
                )}

                <h3 className="text-base font-semibold text-gray-900 leading-snug m-0 mb-0.5">
                    {job.title || 'Untitled Role'} ({job.duplicateCount ?? 1})
                </h3>

                <div
                    style={{
                        backgroundColor: getDateGradationColor(job.date || job.last_updated),
                        color: '#fff',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        display: 'inline-block',
                    }}
                    className="text-[10px] font-semibold"
                >
                    {job.last_updated
                        ? `Last Updated: ${new Date(job.last_updated).toLocaleDateString()}`
                        : 'Last Updated: N/A'}
                </div>
            </div>

            {/* Details Section */}
            <div className="text-gray-600 space-y-1.5">
                <div>
                    {hasAppliedCompany && (
                        <div className="text-left mb-1">
                            <span
                                className="inline-block text-[10px] font-medium bg-orange-50 text-orange-700 border border-orange-200 px-1.5 py-0.5 rounded"
                                title="You have applied to this company before"
                            >
                                AB-Co ⚠️
                            </span>
                        </div>
                    )}
                    <div>
                        <strong>Company:</strong> {job.company || 'N/A'}
                    </div>
                </div>

                <div>
                    <strong>Platform:</strong>{' '}
                    <span
                        style={{ backgroundColor: getPlatformColor(job.platform), color: 'white' }}
                        className="text-[10px] font-bold border rounded p-1 m-1"
                    >
                        {job.platform || 'N/A'}
                    </span>
                </div>

                <div className="flex justify-between gap-2">
                    <span>
                        <strong>Loc:</strong> {job.location || 'N/A'}
                    </span>
                    <span>
                        <strong>Emp Type:</strong>{' '}
                        {job.is_staffing_agency ? 'Staffing Agency' : 'Direct Hire'}
                    </span>
                </div>

                <div className="flex justify-between gap-2">
                    <span>
                        <strong>US Eligible:</strong> {usEligibleLabel}
                    </span>
                    <span>
                        <strong>Comp:</strong><br /> {job.comp || 'N/A'}
                    </span>
                </div>

                <div className="text-center pt-1.5 mt-1 border-t border-gray-100">
                    <strong>Status:</strong> {job.status || 'N/A'}
                </div>

                {/* Quick Link Buttons (Gmail & New Tab) */}
                <div className="flex justify-center items-center gap-3 mt-4 mb-2">
                    {job.gmail_link && (
                        <a
                            href={job.gmail_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ backgroundColor: '#ea4335', color: '#fff' }}
                            className="inline-block box-border text-center py-1.5 px-3 rounded no-underline font-bold text-[13px] w-20"
                            onClick={(e) => e.stopPropagation()}
                        >
                            Gmail
                        </a>
                    )}

                    {job.url && (
                        <a
                            href={
                                (job.platform?.toLowerCase() || '').includes('ziprecruiter')
                                    ? job.url.split('?')[0]
                                    : job.url
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ backgroundColor: '#0066cc', color: '#fff' }}
                            className="inline-block box-border text-center py-1.5 px-3 rounded no-underline font-bold text-[13px] w-20"
                            onClick={(e) => e.stopPropagation()}
                        >
                            New tab
                        </a>
                    )}
                </div>
            </div>
        </div>
    );
});

export default JobCard;