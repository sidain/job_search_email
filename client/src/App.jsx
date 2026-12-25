import axios from 'axios';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { List, useDynamicRowHeight } from 'react-window';
import ConfirmModal from './components/ConfirmModal';
import JobCard from './components/JobCard';
import TagInput from './components/TagInput';
import {normalizeUsEligible} from './utils/jobNormalization';


function Row({
    index,
    style,
    rows,
    selectedJob,
    setSelectedJob,
    handleDeleteJob,
    handleApplyJob,
    handleToggleBookmark,
    toggleCompanyCollapse,
    getMsgIdColor,
    getDateGradationColor,
    getPlatformColor,
    duplicateCounts,
    appliedCompaniesSet,
    appliedRolesSet,
}) {
    const row = rows[index];
    if (!row) return null;

    if (row.type === 'header') {
        return (
            <div style={style} className="px-4 pt-4 pb-1">
                <div
                    onClick={() => toggleCompanyCollapse(row.groupKey)}
                    className="bg-gray-200 px-3 py-1.5 rounded text-[11px] font-bold text-gray-700 flex justify-between items-center cursor-pointer hover:bg-gray-300 transition-colors duration-200"
                    title={row.groupKey}
                >
                    <span className="truncate pr-2 flex items-center gap-1.5 min-w-0">
                        <span className="shrink-0">{row.isCollapsed ? '▶' : '▼'}</span>
                        {row.hasAppliedRole && (
                            <span
                                className="text-[9px] font-semibold bg-amber-100 text-amber-800 border border-amber-300 px-1.5 py-0.5 rounded shrink-0"
                                title="You have applied to this role and company before"
                            >
                                AB-Role ⚠️
                            </span>
                        )}
                        {row.hasAppliedCompany && (
                            <span
                                className="text-[9px] font-medium bg-orange-50 text-orange-700 border border-orange-200 px-1.5 py-0.5 rounded shrink-0"
                                title="You have applied to this company before"
                            >
                                AB-Co ⚠️
                            </span>
                        )}
                        <span className="truncate">
                            {row.isTitleCompanyHeader ? '💼' : '🏢'} {row.groupKey}
                        </span>
                    </span>
                    <span className="bg-white text-gray-600 rounded-full px-2 py-0.5 text-[10px] shadow-sm shrink-0">
                        {row.count} {row.count === 1 ? 'job' : 'jobs'}
                    </span>
                </div>
            </div>
        );
    }

    if (row.type === 'company-header') {
        return (
            <div style={style} className="px-4 pt-4 pb-1">
                <div
                    onClick={() => toggleCompanyCollapse(row.groupKey, false)}
                    className="bg-gray-200 px-3 py-1.5 rounded text-[11px] font-bold text-gray-800 flex justify-between items-center cursor-pointer hover:bg-gray-300 transition-colors duration-200"
                    title={row.label}
                >
                    <span className="truncate pr-2 flex items-center gap-1.5 min-w-0">
                        <span className="shrink-0">{row.isCollapsed ? '▶' : '▼'}</span>
                        {row.hasAppliedCompany && (
                            <span
                                className="text-[9px] font-medium bg-orange-50 text-orange-700 border border-orange-200 px-1.5 py-0.5 rounded shrink-0"
                                title="You have applied to this company before"
                            >
                                AB-Co ⚠️
                            </span>
                        )}
                        <span className="truncate">🏢 {row.label}</span>
                    </span>
                    <span className="bg-white text-gray-700 rounded-full px-2 py-0.5 text-[10px] shadow-sm shrink-0">
                        {row.count} {row.count === 1 ? 'job' : 'jobs'}
                    </span>
                </div>
            </div>
        );
    }

    if (row.type === 'title-header') {
        const headerBgColor = row.allOlderThanTwoWeeks
            ? getDateGradationColor(row.newestJobDate)
            : null;
        const isDarkHeaderBg =
            headerBgColor && headerBgColor !== 'transparent' && headerBgColor !== '#ffcc00';

        return (
            <div style={style} className="pl-7 pr-4 pt-2 pb-1">
                <div
                    onClick={() => toggleCompanyCollapse(row.groupKey, true)}
                    style={
                        headerBgColor
                            ? {
                                  backgroundColor: headerBgColor,
                                  borderColor: headerBgColor,
                                  color: isDarkHeaderBg ? '#ffffff' : '#111827',
                              }
                            : undefined
                    }
                    className={`border px-2.5 py-1 rounded text-[11px] font-semibold flex justify-between items-center cursor-pointer transition-colors duration-200 ${
                        headerBgColor
                            ? 'hover:opacity-90'
                            : row.isCollapsed
                            ? 'bg-amber-100 border-amber-300 text-amber-900 hover:bg-amber-200'
                            : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                    }`}
                    title={row.label}
                >
                    <span className="truncate pr-2 flex items-center gap-1.5 min-w-0">
                        <span className="shrink-0">{row.isCollapsed ? '▶' : '▼'}</span>
                        {row.hasAppliedRole && (
                            <span
                                className="text-[9px] font-semibold bg-amber-100 text-amber-800 border border-amber-300 px-1.5 py-0.5 rounded shrink-0"
                                title="You have applied to this role and company before"
                            >
                                AB-Role ⚠️
                            </span>
                        )}
                        <span className="truncate">💼 {row.label}</span>
                    </span>
                    <span className="bg-white text-slate-600 rounded-full px-2 py-0.5 text-[10px] border border-slate-200 shrink-0">
                        {row.count}
                    </span>
                </div>
            </div>
        );
    }

    const normTitle = (row.job.title || '').trim().toLowerCase();
    const normCompany = (row.job.company || '').trim().toLowerCase();
    const key = `${normTitle}|||${normCompany}`;
    const hasAppliedCompany =
        row.job.status !== 'Applied' &&
        (Boolean(row.job.appliedCompanyBefore ?? row.job.appliedBefore) ||
            (Boolean(normCompany) && Boolean(appliedCompaniesSet?.has(normCompany))));
    const hasAppliedRole =
        row.job.status !== 'Applied' &&
        (Boolean(row.job.appliedRoleBefore) ||
            (Boolean(normTitle && normCompany) && Boolean(appliedRolesSet?.has(key))));
    const indentClass =
        row.nestLevel === 2 ? 'pl-10' : row.nestLevel === 1 || row.grouped ? 'pl-6' : '';

    return (
        <div style={style} className={`px-4 py-1.5 ${indentClass}`}>
            <JobCard
                job={row.job}
                isSelected={selectedJob && selectedJob._id === row.job._id}
                onSelect={setSelectedJob}
                onDelete={handleDeleteJob}
                onToggleBookmark={handleToggleBookmark}
                onApply={handleApplyJob}
                getMsgIdColor={getMsgIdColor}
                getDateGradationColor={getDateGradationColor}
                getPlatformColor={getPlatformColor}
                duplicateCount={duplicateCounts?.get(key) ?? row.job.duplicateCount ?? 1}
                hasAppliedCompany={hasAppliedCompany}
                hasAppliedRole={hasAppliedRole}
            />
        </div>
    );
}

function App() {
    const platformDropdownRef = React.useRef(null);
    const locationDropdownRef = React.useRef(null);
    const companyDropdownRef = React.useRef(null);
    const listRef = useRef(null);

    const [jobs, setJobs] = useState([]);
    const [jobsStatsData, setJobsStatsData] = useState([]);
    const [selectedJob, setSelectedJob] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedJobId, setSelectedJobId] = useState(null);
    const [ jobLogsSummary, setJobLogsSummary] = useState(null);

    const [sortBy, setSortBy] = useState(localStorage.getItem('sortBy') || 'date-asc');
    const [searchTerm, setSearchTerm] = useState(localStorage.getItem('searchTerm') || '');
    const [isScanning, setIsScanning] = useState(false);
    const [scanMessage, setScanMessage] = useState('');

    const [collapsedCompanies, setCollapsedCompanies] = useState({});

    const [excludeAppliedBefore, setExcludeAppliedBefore] = useState(() => {
        const saved = localStorage.getItem('excludeAppliedBefore');
        return saved !== null ? JSON.parse(saved) : false;
    });

    useEffect(() => {
        localStorage.setItem('excludeAppliedBefore', JSON.stringify(excludeAppliedBefore));
    }, [excludeAppliedBefore]);

    const [groupByCompany, setGroupByCompany] = useState(() => {
        const saved = localStorage.getItem('groupByCompany');
        return saved !== null ? JSON.parse(saved) : false;
    });

    const [groupByCompanyAndTitle, setGroupByCompanyAndTitle] = useState(() => {
        const saved = localStorage.getItem('groupByCompanyAndTitle');
        return saved !== null ? JSON.parse(saved) : false;
    });

    const [groupByCompanyThenTitle, setGroupByCompanyThenTitle] = useState(() => {
        const saved = localStorage.getItem('groupByCompanyThenTitle');
        return saved !== null ? JSON.parse(saved) : false;
    });

    useEffect(() => {
        localStorage.setItem('groupByCompanyThenTitle', JSON.stringify(groupByCompanyThenTitle));
    }, [groupByCompanyThenTitle]);

    const toggleCompanyCollapse = (groupKey, defaultCollapsed = false) => {
        setCollapsedCompanies((prev) => {
            const current = prev[groupKey] ?? defaultCollapsed;
            return {
                ...prev,
                [groupKey]: !current,
            };
        });
    };

    const handleGroupByCompanyChange = (checked) => {
        setGroupByCompany(checked);
        if (checked) {
            setGroupByCompanyAndTitle(false);
            setGroupByCompanyThenTitle(false);
        }
    };

    const handleGroupByCompanyAndTitleChange = (checked) => {
        setGroupByCompanyAndTitle(checked);
        if (checked) {
            setGroupByCompany(false);
            setGroupByCompanyThenTitle(false);
        }
    };

    const handleGroupByCompanyThenTitleChange = (checked) => {
        setGroupByCompanyThenTitle(checked);
        if (checked) {
            setGroupByCompany(false);
            setGroupByCompanyAndTitle(false);
        }
    };

    const handleToggleBookmark = async (jobId, currentSavedStatus) => {
        if (!jobId) return;

        try {
            const response = await axios.patch(`http://localhost:5000/api/jobs/${jobId}`, {
                isSaved: !currentSavedStatus,
            });

            const updatedJobFromServer = response.data.job;

            setJobs((prevJobs) =>
                prevJobs.map((job) => (job._id === jobId ? updatedJobFromServer : job))
            );

            if (selectedJob && selectedJob._id === jobId) {
                setSelectedJob(updatedJobFromServer);
            }
        } catch (error) {
            console.error('Error toggling bookmark status:', error);
        }
    };

    

    const [actionPopup, setActionPopup] = useState(null);
    const [popupTimer, setPopupTimer] = useState(null);

    const showActionPopup = (message, count, undoIds = null) => {
        if (popupTimer) clearTimeout(popupTimer);
        setActionPopup({ message, count, undoIds });

        const timer = setTimeout(() => {
            setActionPopup(null);
            setPopupTimer(null);
        }, 6000);
        setPopupTimer(timer);
    };

    const duplicateCounts = useMemo(() => {
        const counts = new Map();
        jobs.forEach((job) => {
            const normTitle = (job.title || '').trim().toLowerCase();
            const normCompany = (job.company || '').trim().toLowerCase();
            const key = `${normTitle}|||${normCompany}`;
            counts.set(key, (counts.get(key) || 0) + 1);
        });
        return counts;
    }, [jobs]);

    const { appliedCompaniesSet, appliedRolesSet } = useMemo(() => {
        const companies = new Set();
        const roles = new Set();

        jobs.forEach((job) => {
            if (job.status === 'Applied') {
                const normTitle = (job.title || '').trim().toLowerCase();
                const normCompany = (job.company || '').trim().toLowerCase();
                if (normCompany) companies.add(normCompany);
                if (normTitle && normCompany) roles.add(`${normTitle}|||${normCompany}`);
            }
        });

        return { appliedCompaniesSet: companies, appliedRolesSet: roles };
    }, [jobs]);

    const [keywordMatchMode, setKeywordMatchMode] = useState(
        localStorage.getItem('keywordMatchMode') || 'any'
    );
    const [statusFilter, setStatusFilter] = useState(
        localStorage.getItem('statusFilter') || 'not_applied'
    );
    const [remoteFilter, setRemoteFilter] = useState(
        localStorage.getItem('remoteFilter') || 'all'
    );
    const [usEligibleFilter, setUsEligibleFilter] = useState(
        localStorage.getItem('usEligibleFilter') || 'all'
    );

    const rowHeight = useDynamicRowHeight({ defaultRowHeight: 140 });

    const [generalKeywords, setGeneralKeywords] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('generalKeywords')) || [];
        } catch {
            return [];
        }
    });

    const [removeKeywords, setRemoveKeywords] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('removeKeywords')) || [];
        } catch {
            return [];
        }
    });

    const [excludeLocations, setExcludeLocations] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('excludeLocations')) || [];
        } catch {
            return [];
        }
    });

    const [isExcludedLocationsOpen, setIsExcludedLocationsOpen] = useState(false);

    const uniqueCompanies = React.useMemo(() => {
        return [...new Set(jobs.map((job) => job.company).filter(Boolean))].sort();
    }, [jobs]);

    const [isCompanyDropdownOpen, setIsCompanyDropdownOpen] = useState(false);

    const [needsReviewOnly, setNeedsReviewOnly] = useState(() => {
        const saved = localStorage.getItem('needsReviewOnly');
        return saved !== null ? JSON.parse(saved) : false;
    });

    useEffect(() => {
        localStorage.setItem('needsReviewOnly', JSON.stringify(needsReviewOnly));
    }, [needsReviewOnly]);

    const [companyFilter, setCompanyFilter] = useState(() => {
        const saved = localStorage.getItem('companyFilter');

        if (saved) {
            try {
                return JSON.parse(saved);
            } catch (e) {
                return [];
            }
        }

        return uniqueCompanies;
    });

    useEffect(() => {
        localStorage.setItem('companyFilter', JSON.stringify(companyFilter));
    }, [companyFilter]);

    const uniquePlatforms = React.useMemo(() => {
        return [...new Set(jobs.map((job) => job.platform).filter(Boolean))].sort();
    }, [jobs]);

    const [isPlatformDropdownOpen, setIsPlatformDropdownOpen] = useState(false);

    const [platformFilter, setPlatformFilter] = useState(() => {
        const saved = localStorage.getItem('platformFilter');
        if (saved) {
            try {
                return JSON.parse(saved);
            } catch (e) {
                return [];
            }
        }
        return uniquePlatforms;
    });

    useEffect(() => {
        localStorage.setItem('platformFilter', JSON.stringify(platformFilter));
    }, [platformFilter]);

    const [isLocationDropdownOpen, setIsLocationDropdownOpen] = useState(false);

    const uniqueLocations = React.useMemo(() => {
        return [...new Set(jobs.map((job) => job.location).filter(Boolean))].sort();
    }, [jobs]);

    const [locationFilter, setLocationFilter] = useState(() => {
        const saved = localStorage.getItem('locationFilter');
        if (saved) {
            try {
                return JSON.parse(saved);
            } catch (e) {
                return [];
            }
        }
        return uniqueLocations;
    });

    useEffect(() => {
        localStorage.setItem('locationFilter', JSON.stringify(locationFilter));
    }, [locationFilter]);

    const getDateGradationColor = (dateString) => {
        if (!dateString) return 'transparent';

        const jobDate = new Date(dateString);
        const currentDate = new Date();

        jobDate.setHours(0, 0, 0, 0);
        currentDate.setHours(0, 0, 0, 0);

        const diffTime = currentDate - jobDate;
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        const diffWeeks = Math.floor(diffDays / 7);

        if (diffWeeks <= 0) {
            return '#0066cc';
        } else if (diffWeeks === 1) {
            return '#3399ff';
        } else if (diffWeeks === 2) {
            return '#ffcc00';
        } else if (diffWeeks === 3) {
            return '#ff9933';
        } else {
            return '#cc0000';
        }
    };

    const jobStatuses = [
        { value: 'all', label: 'All' },
        { value: 'applied', label: 'Applied' },
        { value: 'not_applied', label: 'Not Applied' },
    ];

    const handleReset = () => {
        setSearchTerm('');
        localStorage.removeItem('searchTerm');

        setRemoteFilter('all');
        localStorage.removeItem('remoteFilter');

        setSortBy('date-asc');
        localStorage.removeItem('sortBy');

        setPlatformFilter(uniquePlatforms);
        localStorage.removeItem('platformFilter');

        setLocationFilter(uniqueLocations);
        localStorage.removeItem('locationFilter');

        setUsEligibleFilter('all');
        localStorage.removeItem('usEligibleFilter');

        setStatusFilter('all');
        localStorage.removeItem('statusFilter');

        setGeneralKeywords([]);
        localStorage.removeItem('generalKeywords');

        setRemoveKeywords([]);
        localStorage.removeItem('removeKeywords');

        setExcludeLocations([]);
        localStorage.removeItem('excludeLocations');
        setIsExcludedLocationsOpen(false);

        setKeywordMatchMode('any');
        localStorage.removeItem('keywordMatchMode');

        setCompanyFilter(uniqueCompanies);
        localStorage.removeItem('companyFilter');

        setNeedsReviewOnly(false);
        localStorage.removeItem('needsReviewOnly');

        setGroupByCompany(false);
        localStorage.removeItem('groupByCompany');

        setGroupByCompanyAndTitle(false);
        localStorage.removeItem('groupByCompanyAndTitle');

        setGroupByCompanyThenTitle(false);
        localStorage.removeItem('groupByCompanyThenTitle');

        setExcludeAppliedBefore(false);
        localStorage.removeItem('excludeAppliedBefore');
    };

    const filteredAndSortedJobs = React.useMemo(() => {
        return [...jobs]
            .filter((job) => {

                const matchesSearch =
                    (job.title && job.title.toLowerCase().includes(searchTerm.toLowerCase())) ||
                    (job.company && job.company.toLowerCase().includes(searchTerm.toLowerCase())) ||
                    (job.platform && job.platform.toLowerCase().includes(searchTerm.toLowerCase())) ||
                    (job.location && job.location.toLowerCase().includes(searchTerm.toLowerCase()));

                const matchesLocationFilter =
                    locationFilter.length === 0 || locationFilter.includes(job.location);

                const matchesExcludeLocations = excludeLocations.every((locTag) => {
                    const lowerLocTag = locTag.toLowerCase();
                    return !(job.location || '').toLowerCase().includes(lowerLocTag);
                });

                // const matchesUsEligible =
                //     usEligibleFilter === 'all' ||
                //     (usEligibleFilter === 'yes' && job.us_eligible) ||
                //     (usEligibleFilter === 'no' && !job.us_eligible);

                const usEligibleStatus = normalizeUsEligible(job.us_eligible);
                const matchesUsEligible =
                    usEligibleFilter === 'all' ||
                    (usEligibleFilter === 'yes' && usEligibleStatus === 'yes') ||
                    (usEligibleFilter === 'no' && usEligibleStatus === 'no');

                const matchPlatformFilter =
                    platformFilter.length === 0 || platformFilter.includes(job.platform);

                const matchCompanyFilter =
                    (companyFilter.length === 0 || companyFilter.includes(job.company)) &&
                    (!needsReviewOnly ||
                        (job.company || '').trim().toLowerCase() === 'needs review');

                const matchStatusFilter =
                    statusFilter === 'all' ||
                    (statusFilter === 'applied' && job.status === 'Applied') ||
                    (statusFilter === 'not_applied' && job.status !== 'Applied');

                const matchesRemoveKeywords = removeKeywords.every((kw) => {
                    const lowerKw = kw.toLowerCase();
                    const containsKeyword =
                        job.title?.toLowerCase().includes(lowerKw) ||
                        job.company?.toLowerCase().includes(lowerKw) ||
                        job.platform?.toLowerCase().includes(lowerKw);
                    return !containsKeyword;
                });

                const normTitle = (job.title || '').trim().toLowerCase();
                const normCompany = (job.company || '').trim().toLowerCase();
                const isSameAsAppliedJob =
                    job.status !== 'Applied' &&
                    (Boolean(job.appliedRoleBefore ?? job.appliedBefore) ||
                        (Boolean(normTitle && normCompany) &&
                            appliedRolesSet.has(`${normTitle}|||${normCompany}`)));

                const matchesExcludeAppliedBefore = !excludeAppliedBefore || !isSameAsAppliedJob;

                const matchesGeneralKeywords =
                    generalKeywords.length === 0 ||
                    (keywordMatchMode === 'any'
                        ? generalKeywords.some((kw) => {
                              const lowerKw = kw.toLowerCase();
                              return (
                                  job.title?.toLowerCase().includes(lowerKw) ||
                                  job.company?.toLowerCase().includes(lowerKw) ||
                                  job.platform?.toLowerCase().includes(lowerKw)
                              );
                          })
                        : generalKeywords.every((kw) => {
                              const lowerKw = kw.toLowerCase();
                              return (
                                  job.title?.toLowerCase().includes(lowerKw) ||
                                  job.company?.toLowerCase().includes(lowerKw) ||
                                  job.platform?.toLowerCase().includes(lowerKw)
                              );
                          }));

                return (
                    matchesSearch &&
                    matchesLocationFilter &&
                    matchesExcludeLocations &&
                    matchPlatformFilter &&
                    matchesUsEligible &&
                    matchStatusFilter &&
                    matchesRemoveKeywords &&
                    matchCompanyFilter &&
                    matchesExcludeAppliedBefore &&
                    matchesGeneralKeywords
                );
            })
            .sort((a, b) => {
                switch (sortBy) {
                    case 'date-desc':
                        return new Date(b.date || 0) - new Date(a.date || 0);
                    case 'date-asc':
                        return new Date(a.date || 0) - new Date(b.date || 0);
                    case 'company-asc':
                        return (a.company || '').localeCompare(b.company || '');
                    case 'company-desc':
                        return (b.company || '').localeCompare(a.company || '');
                    case 'platform-asc':
                        return (a.platform || '').localeCompare(b.platform || '');
                    case 'platform-desc':
                        return (b.platform || '').localeCompare(a.platform || '');
                    case 'status':
                        return (a.status || '').localeCompare(b.status || '');
                    default:
                        return 0;
                }
            });
    }, [
        jobs,
        appliedRolesSet,
        searchTerm,
        locationFilter,
        excludeLocations,
        usEligibleFilter,
        platformFilter,
        statusFilter,
        removeKeywords,
        generalKeywords,
        keywordMatchMode,
        sortBy,
        companyFilter,
        needsReviewOnly,
        excludeAppliedBefore,
    ]);

    let groupedJobs = null;
    if (groupByCompany) {
        groupedJobs = Object.groupBy(filteredAndSortedJobs, (job) => job.company || 'Unknown Company');
    } else if (groupByCompanyAndTitle) {
        groupedJobs = Object.groupBy(filteredAndSortedJobs, (job) => {
            const comp = job.company || 'Unknown Company';
            const title = job.title || 'Untitled Role';
            return `${comp} — ${title}`;
        });
    }

    const collapseAll = () => {
        if (groupByCompanyThenTitle) {
            const allCollapsed = {};
            filteredAndSortedJobs.forEach((job) => {
                const companyName = job.company || 'Unknown Company';
                const jobTitle = job.title || 'Untitled Role';
                allCollapsed[`company:${companyName}`] = true;
                allCollapsed[`title:${companyName}|||${jobTitle}`] = true;
            });
            setCollapsedCompanies(allCollapsed);
            return;
        }

        if (!groupedJobs) return;

        const allCollapsed = {};
        Object.keys(groupedJobs).forEach((key) => {
            allCollapsed[key] = true;
        });

        setCollapsedCompanies(allCollapsed);
    };

    const expandAll = () => {
        if (!groupByCompanyThenTitle) {
            setCollapsedCompanies({});
            return;
        }

        const allExpanded = {};
        filteredAndSortedJobs.forEach((job) => {
            const companyName = job.company || 'Unknown Company';
            const jobTitle = job.title || 'Untitled Role';
            allExpanded[`company:${companyName}`] = false;
            allExpanded[`title:${companyName}|||${jobTitle}`] = false;
        });
        setCollapsedCompanies(allExpanded);
    };

    const handleToggleAllHeaders = () => {
        if (groupByCompanyThenTitle) {
            const keys = [];
            filteredAndSortedJobs.forEach((job) => {
                const companyName = job.company || 'Unknown Company';
                const jobTitle = job.title || 'Untitled Role';
                keys.push(`company:${companyName}`);
                keys.push(`title:${companyName}|||${jobTitle}`);
            });
            const uniqueKeys = [...new Set(keys)];
            const allCollapsedNow =
                uniqueKeys.length > 0 &&
                uniqueKeys.every((k) =>
                    k.startsWith('title:')
                        ? (collapsedCompanies[k] ?? true) === true
                        : !!collapsedCompanies[k]
                );

            const next = { ...collapsedCompanies };
            uniqueKeys.forEach((k) => {
                next[k] = !allCollapsedNow;
            });
            setCollapsedCompanies(next);
            return;
        }

        if (!groupedJobs) return;
        const groupKeys = Object.keys(groupedJobs);
        const allCollapsedNow =
            groupKeys.length > 0 && groupKeys.every((k) => !!collapsedCompanies[k]);

        const next = { ...collapsedCompanies };
        groupKeys.forEach((k) => {
            next[k] = !allCollapsedNow;
        });
        setCollapsedCompanies(next);
    };

    const handleToggleCompanyHeaders = () => {
        if (groupByCompanyThenTitle) {
            const companyKeys = [
                ...new Set(
                    filteredAndSortedJobs.map(
                        (job) => `company:${job.company || 'Unknown Company'}`
                    )
                ),
            ];
            const allCollapsedNow =
                companyKeys.length > 0 && companyKeys.every((k) => !!collapsedCompanies[k]);

            const next = { ...collapsedCompanies };
            companyKeys.forEach((k) => {
                next[k] = !allCollapsedNow;
            });
            setCollapsedCompanies(next);
            return;
        }

        if (!groupByCompany || !groupedJobs) return;
        const keys = Object.keys(groupedJobs);
        const allCollapsedNow = keys.length > 0 && keys.every((k) => !!collapsedCompanies[k]);

        const next = { ...collapsedCompanies };
        keys.forEach((k) => {
            next[k] = !allCollapsedNow;
        });
        setCollapsedCompanies(next);
    };

    const handleToggleTitleHeaders = () => {
        if (!groupByCompanyThenTitle) return;

        const titleKeys = [
            ...new Set(
                filteredAndSortedJobs.map((job) => {
                    const companyName = job.company || 'Unknown Company';
                    const jobTitle = job.title || 'Untitled Role';
                    return `title:${companyName}|||${jobTitle}`;
                })
            ),
        ];

        const allCollapsedNow =
            titleKeys.length > 0 &&
            titleKeys.every((k) => (collapsedCompanies[k] ?? true) === true);

        const next = { ...collapsedCompanies };
        titleKeys.forEach((k) => {
            next[k] = !allCollapsedNow;
        });
        setCollapsedCompanies(next);
    };

    const { isAllCollapsed, isCompanyCollapsed, isTitleCollapsed } = useMemo(() => {
        if (groupByCompanyThenTitle) {
            const companyKeys = [
                ...new Set(
                    filteredAndSortedJobs.map(
                        (job) => `company:${job.company || 'Unknown Company'}`
                    )
                ),
            ];
            const titleKeys = [
                ...new Set(
                    filteredAndSortedJobs.map((job) => {
                        const companyName = job.company || 'Unknown Company';
                        const jobTitle = job.title || 'Untitled Role';
                        return `title:${companyName}|||${jobTitle}`;
                    })
                ),
            ];

            const companyState =
                companyKeys.length > 0 && companyKeys.every((k) => !!collapsedCompanies[k]);
            const titleState =
                titleKeys.length > 0 &&
                titleKeys.every((k) => (collapsedCompanies[k] ?? true) === true);

            return {
                isAllCollapsed: companyState && titleState,
                isCompanyCollapsed: companyState,
                isTitleCollapsed: titleState,
            };
        }

        const groupKeys = groupedJobs ? Object.keys(groupedJobs) : [];
        const allState =
            groupKeys.length > 0 && groupKeys.every((k) => !!collapsedCompanies[k]);

        return {
            isAllCollapsed: allState,
            isCompanyCollapsed: groupByCompany ? allState : false,
            isTitleCollapsed: false,
        };
    }, [
        groupByCompany,
        groupByCompanyThenTitle,
        filteredAndSortedJobs,
        groupedJobs,
        collapsedCompanies,
    ]);

    const rows = useMemo(() => {
        if (groupByCompanyThenTitle) {
            const byCompany = Object.groupBy(
                filteredAndSortedJobs,
                (job) => job.company || 'Unknown Company'
            );

            const out = [];
            for (const [companyName, companyJobs] of Object.entries(byCompany)) {
                const companyKey = `company:${companyName}`;
                const isCompanyCollapsedNow = !!collapsedCompanies[companyKey];
                const normCompany = companyName.trim().toLowerCase();
                const hasAppliedCompany =
                    Boolean(normCompany) &&
                    appliedCompaniesSet.has(normCompany) &&
                    companyJobs.some((j) => j.status !== 'Applied');

                out.push({
                    type: 'company-header',
                    groupKey: companyKey,
                    label: companyName,
                    count: companyJobs.length,
                    isCollapsed: isCompanyCollapsedNow,
                    hasAppliedCompany,
                });

                if (!isCompanyCollapsedNow) {
                    const byTitle = Object.groupBy(
                        companyJobs,
                        (job) => job.title || 'Untitled Role'
                    );

                    const twoWeeksCutoff = new Date();
                    twoWeeksCutoff.setHours(0, 0, 0, 0);
                    twoWeeksCutoff.setDate(twoWeeksCutoff.getDate() - 14);

                    for (const [jobTitle, titleJobs] of Object.entries(byTitle)) {
                        const titleKey = `title:${companyName}|||${jobTitle}`;
                        const isTitleCollapsedNow = collapsedCompanies[titleKey] ?? true;
                        const normTitle = jobTitle.trim().toLowerCase();
                        const hasAppliedRole =
                            Boolean(normTitle && normCompany) &&
                            appliedRolesSet.has(`${normTitle}|||${normCompany}`) &&
                            titleJobs.some((j) => j.status !== 'Applied');

                        let allOlderThanTwoWeeks = titleJobs.length > 0;
                        let newestJobDate = null;
                        let newestJobTs = -Infinity;

                        for (const j of titleJobs) {
                            const rawDate = j.date || j.last_updated;
                            if (!rawDate) {
                                allOlderThanTwoWeeks = false;
                                continue;
                            }
                            const d = new Date(rawDate);
                            d.setHours(0, 0, 0, 0);
                            const ts = d.getTime();
                            if (Number.isNaN(ts) || ts >= twoWeeksCutoff.getTime()) {
                                allOlderThanTwoWeeks = false;
                            }
                            if (!Number.isNaN(ts) && ts > newestJobTs) {
                                newestJobTs = ts;
                                newestJobDate = rawDate;
                            }
                        }

                        out.push({
                            type: 'title-header',
                            groupKey: titleKey,
                            label: jobTitle,
                            count: titleJobs.length,
                            isCollapsed: isTitleCollapsedNow,
                            hasAppliedRole,
                            allOlderThanTwoWeeks,
                            newestJobDate,
                        });

                        if (!isTitleCollapsedNow) {
                            titleJobs.forEach((job) =>
                                out.push({ type: 'job', job, nestLevel: 2 })
                            );
                        }
                    }
                }
            }
            return out;
        }

        if ((!groupByCompany && !groupByCompanyAndTitle) || !groupedJobs) {
            return filteredAndSortedJobs.map((job) => ({ type: 'job', job, nestLevel: 0 }));
        }

        const out = [];
        for (const [groupKey, groupJobs] of Object.entries(groupedJobs)) {
            const isCollapsed = collapsedCompanies[groupKey] || false;
            const sampleJob = groupJobs[0];
            const normCompany = (sampleJob?.company || '').trim().toLowerCase();
            const normTitle = (sampleJob?.title || '').trim().toLowerCase();

            const hasAppliedCompany =
                Boolean(normCompany) &&
                appliedCompaniesSet.has(normCompany) &&
                groupJobs.some((j) => j.status !== 'Applied');

            const hasAppliedRole =
                groupByCompanyAndTitle &&
                Boolean(normTitle && normCompany) &&
                appliedRolesSet.has(`${normTitle}|||${normCompany}`) &&
                groupJobs.some((j) => j.status !== 'Applied');

            out.push({
                type: 'header',
                groupKey,
                count: groupJobs.length,
                isCollapsed,
                isTitleCompanyHeader: groupByCompanyAndTitle,
                hasAppliedCompany,
                hasAppliedRole,
            });
            if (!isCollapsed) {
                groupJobs.forEach((job) => out.push({ type: 'job', job, nestLevel: 1 }));
            }
        }

        return out;
    }, [
        groupByCompany,
        groupByCompanyAndTitle,
        groupByCompanyThenTitle,
        groupedJobs,
        filteredAndSortedJobs,
        collapsedCompanies,
        appliedCompaniesSet,
        appliedRolesSet,
    ]);

    const fetchJobs = async () => {
        setLoading(true);
        axios
            .get('http://localhost:5000/api/jobs')
            .then((response) => {
                setJobs(response.data);

                if (response.data.length > 0 && !selectedJob) {
                    setSelectedJob(response.data[0]);
                }

                setLoading(false);
            })
            .catch((err) => {
                console.log(' Error fetching data:', err);
                setError('Failed to fetch data.');
                setLoading(false);
            });
    };

    const handleScrollToTop = () => {
        if (!listRef.current || rows.length === 0) return;
        if (typeof listRef.current.scrollToRow === 'function') {
            listRef.current.scrollToRow({ index: 0, align: 'start' });
        } else if (typeof listRef.current.scrollTo === 'function') {
            listRef.current.scrollTo(0);
        }
    };

    const handleScrollToBottom = () => {
        if (!listRef.current || rows.length === 0) return;
        const lastIndex = rows.length - 1;
        if (typeof listRef.current.scrollToRow === 'function') {
            listRef.current.scrollToRow({ index: lastIndex, align: 'end' });
        } else if (typeof listRef.current.scrollTo === 'function') {
            listRef.current.scrollTo(lastIndex * 160);
        }
    };

    const getMsgIdColor = (msgId) => {
        if (!msgId) return '#f0f0f0';
        let hash = 0;
        for (let i = 0; i < msgId.length; i++) {
            hash += msgId.charCodeAt(i) + ((hash << 5) - hash);
        }

        const hue = Math.abs(hash) % 360;

        return `hsl(${hue}, 70%, 85%)`;
    };

    const getPlatformColor = (platform) => {
        if (!platform) return '#333';
        const p = platform.toLowerCase();

        if (p.includes('linkedin')) return '#0a66c2';
        if (p.includes('indeed')) return '#003a9b';
        if (p.includes('glassdoor')) return '#0caa41';
        if (p.includes('handshake')) return 'rgb(255, 230, 9)';
        if (p.includes('google') || p.includes('job alerts from google')) return '#ea4335';

        return '#555';
    };

    const handleConfirmDelete = async () => {
        if (!selectedJobId) return;

        try {
            await axios.delete(`http://localhost:5000/api/jobs/${selectedJobId}`);
            setJobs((prevJobs) => prevJobs.filter((job) => job._id !== selectedJobId));
            setIsModalOpen(false);
            setSelectedJobId(null);
        } catch (error) {
            console.error('Error deleting job listing:', error);
        }
    };

    const handleRunJobListingScan = async () => {
        setIsScanning(true);
        setScanMessage('Scanning emails...1');

        try {
            const response = await axios.post('http://localhost:5000/api/jobs/emailJobScan1', {
                dryRun: false,
                noEnrich: false,
            });

            setScanMessage(response.data.message || 'Scanning emails in background');

            const pollInterval = setInterval(async () => {
                try {
                    const statusRes = await axios.get('http://localhost:5000/api/jobs/emailScan/status');

                    setScanMessage(`Last log line: ${statusRes.data.lastLogLine || 'N/A'}`);

                    if (!statusRes.data.isScanning) {
                        clearInterval(pollInterval);

                        fetchJobs();
                        setIsScanning(false);

                        const durationMsg = statusRes.data.duration
                            ? `Email scan complete (${statusRes.data.duration}s) \n Last log line: ${statusRes.data.lastLogLine || 'N/A'}`
                            : 'Email scan complete!';

                        setScanMessage(durationMsg);

                        setTimeout(() => {
                            setScanMessage('');
                        }, 6000);
                    }
                } catch (pollErr) {
                    console.error('Error checking scan status', pollErr);
                }
            }, 5000);
        } catch (error) {
            console.error('Error scanning emails:', error);
            setScanMessage('Error scanning emails');
            setIsScanning(false);
        }
    };

    const handleRunEmailAppliedScan = async () => {
        setIsScanning(true);
        setScanMessage('Scanning emails...1');

        try {
            const response = await axios.post('http://localhost:5000/api/jobs/emailAppliedScan', {
                dryRun: false,
                noEnrich: false,
            });

            setScanMessage(response.data.message || 'Scanning emails in background');

            const pollInterval = setInterval(async () => {
                try {
                    const statusRes = await axios.get('http://localhost:5000/api/jobs/emailScan/status');

                    setScanMessage(`Last log line: ${statusRes.data.lastLogLine || 'N/A'}`);

                    if (!statusRes.data.isScanning) {
                        clearInterval(pollInterval);

                        fetchJobs();
                        setIsScanning(false);

                        const durationMsg = statusRes.data.duration
                            ? `Email scan complete (${statusRes.data.duration}s) \n Last log line: ${statusRes.data.lastLogLine || 'N/A'}`
                            : 'Email scan complete!';

                        setScanMessage(durationMsg);

                        setTimeout(() => {
                            setScanMessage('');
                        }, 6000);
                    }
                } catch (pollErr) {
                    console.error('Error checking scan status', pollErr);
                }
            }, 5000);
        } catch (error) {
            console.error('Error scanning emails:', error);
            setScanMessage('Error scanning emails');
            setIsScanning(false);
        }
    };

    const handleRunEmailScan = async () => {
        setIsScanning(true);
        setScanMessage('Scanning emails...1');

        try {
            const response = await axios.post('http://localhost:5000/api/jobs/emailScan', {
                dryRun: false,
                noEnrich: false,
            });

            setScanMessage(response.data.message || 'Scanning emails in background');

            const pollInterval = setInterval(async () => {
                try {
                    const statusRes = await axios.get('http://localhost:5000/api/jobs/emailScan/status');

                    setScanMessage(`Last log line: ${statusRes.data.lastLogLine || 'N/A'}`);

                    if (!statusRes.data.isScanning) {
                        clearInterval(pollInterval);

                        fetchJobs();
                        setIsScanning(false);

                        const durationMsg = statusRes.data.duration
                            ? `Email scan complete (${statusRes.data.duration}s) \n Last log line: ${statusRes.data.lastLogLine || 'N/A'}`
                            : 'Email scan complete!';

                        setScanMessage(durationMsg);

                        setTimeout(() => {
                            setScanMessage('');
                        }, 6000);
                    }
                } catch (pollErr) {
                    console.error('Error checking scan status', pollErr);
                }
            }, 5000);
        } catch (error) {
            console.error('Error scanning emails:', error);
            setScanMessage('Error scanning emails');
            setIsScanning(false);
        }
    };

    const handleDeleteJob = async (jobId, scope = 'series') => {
        if (!jobId) return;

        const jobToDelete = jobs.find((j) => j._id === jobId);
        if (!jobToDelete) return;

        const matchingJobs =
            scope === 'single'
                ? [jobToDelete]
                : jobs.filter(
                      (job) =>
                          (job.company || '').trim().toLowerCase() ===
                              (jobToDelete.company || '').trim().toLowerCase() &&
                          (job.title || '').trim().toLowerCase() ===
                              (jobToDelete.title || '').trim().toLowerCase()
                  );

        const matchingIds = new Set(matchingJobs.map((j) => j._id));

        try {
            const encodedCompany = encodeURIComponent(jobToDelete.company || '');
            const encodedTitle = encodeURIComponent(jobToDelete.title || '');
            const url =
                scope === 'single'
                    ? `http://localhost:5000/api/jobs/${jobId}?scope=single`
                    : `http://localhost:5000/api/jobs/${jobId}?scope=series&company=${encodedCompany}&title=${encodedTitle}`;

            const response = await axios.delete(url);
            const modifiedCount = response.data?.modifiedCount ?? matchingJobs.length;

            setJobs((prevJobs) => {
                const updatedJobs = prevJobs.filter((job) => !matchingIds.has(job._id));
                if (selectedJob && matchingIds.has(selectedJob._id)) {
                    setSelectedJob(updatedJobs.length > 0 ? updatedJobs[0] : null);
                }
                return updatedJobs;
            });

            showActionPopup(
                `Deleted "${jobToDelete.title || 'Untitled Role'}"`,
                modifiedCount,
                matchingJobs
            );
        } catch (error) {
            console.error('Error deleting job listings:', error);
        }
    };

    const handleApplyJob = async (jobId) => {
        if (!jobId) return;

        try {
            const response = await axios.patch(`http://localhost:5000/api/jobs/${jobId}`, {
                status: 'Applied',
            });

            const updatedJobFromServer = response.data.job;
            const modifiedCount = response.data?.modifiedCount ?? 1;

            setJobs((prevJobs) =>
                prevJobs.map((job) => (job._id === jobId ? updatedJobFromServer : job))
            );

            if (selectedJob && selectedJob._id === jobId) {
                setSelectedJob(updatedJobFromServer);
            }

            showActionPopup(
                `Marked "${updatedJobFromServer?.title || 'Job'}" as Applied`,
                modifiedCount
            );
        } catch (error) {
            console.error('Error marking job as applied:', error);
        }
    };

    const handleUndoDelete = async () => {
        if (!actionPopup?.undoIds?.length) return;

        if (popupTimer) {
            clearTimeout(popupTimer);
            setPopupTimer(null);
        }

        try {
            await Promise.all(
                actionPopup.undoIds.map((job) =>
                    axios.post(`http://localhost:5000/api/jobs/${job._id}/undo`)
                )
            );

            setJobs((prevJobs) => [...actionPopup.undoIds, ...prevJobs]);
            setSelectedJob(actionPopup.undoIds[0]);
            setActionPopup(null);
        } catch (error) {
            console.error('Error undoing deletion:', error);
        }
    };

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (platformDropdownRef.current && !platformDropdownRef.current.contains(event.target)) {
                setIsPlatformDropdownOpen(false);
            }

            if (locationDropdownRef.current && !locationDropdownRef.current.contains(event.target)) {
                setIsLocationDropdownOpen(false);
            }

            if (companyDropdownRef.current && !companyDropdownRef.current.contains(event.target)) {
                setIsCompanyDropdownOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    useEffect(() => {
        localStorage.setItem('groupByCompany', JSON.stringify(groupByCompany));
    }, [groupByCompany]);

    useEffect(() => {
        localStorage.setItem('groupByCompanyAndTitle', JSON.stringify(groupByCompanyAndTitle));
    }, [groupByCompanyAndTitle]);

    useEffect(() => {
        localStorage.setItem('generalKeywords', JSON.stringify(generalKeywords));
    }, [generalKeywords]);

    useEffect(() => {
        localStorage.setItem('removeKeywords', JSON.stringify(removeKeywords));
    }, [removeKeywords]);

    useEffect(() => {
        localStorage.setItem('excludeLocations', JSON.stringify(excludeLocations));
    }, [excludeLocations]);

    useEffect(() => {
        localStorage.setItem('keywordMatchMode', keywordMatchMode);
    }, [keywordMatchMode]);

    useEffect(() => {
        localStorage.setItem('searchTerm', searchTerm);
    }, [searchTerm]);

    useEffect(() => {
        localStorage.setItem('remoteFilter', remoteFilter);
    }, [remoteFilter]);

    useEffect(() => {
        localStorage.setItem('sortBy', sortBy);
    }, [sortBy]);

    useEffect(() => {
        localStorage.setItem('usEligibleFilter', usEligibleFilter);
    }, [usEligibleFilter]);

    useEffect(() => {
        localStorage.setItem('statusFilter', statusFilter);
    }, [statusFilter]);


    // HERE
    const [statsError, setStatsError] = useState(null);
    const [logsError, setLogsError] = useState(null);

    useEffect(() => {
        let active = true;
        axios.get('http://localhost:5000/api/jobs/logs')
            .then((res) => {
                if (!active) return;
                setJobLogsSummary(res.data);
                setLogsError(null);
            })
            .catch((err) => {
                if (!active) return;
                console.error('Error fetching logs:', err);
                setLogsError('Failed to load logs.');
            });
        return () => { active = false; };
    }, []);

    useEffect(() => {
        let active = true;
        axios.get('http://localhost:5000/api/jobs/stats')
            .then((res) => {
                if (!active) return;
                setJobsStatsData(res.data);
                setStatsError(null);
            })
            .catch((err) => {
                if (!active) return;
                console.error('Error fetching stats:', err);
                setStatsError('Failed to load stats.');
            });
        return () => { active = false; };
    }, []);

    useEffect(() => {
        let active = true;

        axios.get('http://localhost:5000/api/jobs')
            .then((res) => {
                if (!active) return;
                setJobs(res.data);
                setSelectedJob((prev) => prev || res.data[0] || null);
                setError(null);
            })
            .catch((err) => {
                if (!active) return;
                console.error('Error fetching jobs:', err);
                setError('Failed to fetch jobs.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => { active = false; };
    }, []);

    // //USEEFFECT FOR LOADING JOB LOGS AND SUMMARY
    // useEffect( () => {
    //     let active = true;

    //     const loadJobLogsSummary = async () => {

    //         try{
    //             const response = await axios.get('http://localhost:5000/api/jobs/logs');
                
    //             if (!active) return;

    //             setJobLogsSummary(response.data);

    //             // setJobsStatsData(response.data);
    //             setError(null);

    //         } catch(err){
    //             if (!active) return;

    //             console.error('Error fetching data:', err);
    //             setError('Failed to fetch data.');
    //         } finally {
    //             if (active) setLoading(false);
    //         }
    //     };

    //     loadJobLogsSummary();

    //     return () => {
    //         active= false;
    //     };

    // }, []);





    // useEffect( () => {
    //     let active = true;

    //     const loadJobStats = async () => {

    //         try{
    //             const response = await axios.get('http://localhost:5000/api/jobs/stats');
    //             if (!active) return;

    //             setJobsStatsData(response.data);
    //             setError(null);

    //         } catch(err){
    //             if (!active) return;

    //             console.error('Error fetching data:', err);
    //             setError('Failed to fetch data.');
    //         } finally {
    //             if (active) setLoading(false);
    //         }
    //     };

    //     loadJobStats();

    //     return () => {
    //         active= false;
    //     };

    // }, []);

    // useEffect( () => {
    //     let active = true;

    //     const loadJobs = async () => {
    //         setLoading(true);

    //         try {
    //             const response = await axios.get('http://localhost:5000/api/jobs');
    //             if (!active) return;

    //             setJobs(response.data);
    //             setSelectedJob((prev) => (prev ? prev : response.data[0] || null));
    //             setError(null);
    //         } catch (err) {
    //             if (!active) return;
    //             console.error('Error fetching data:', err);
    //             setError('Failed to fetch data.');
    //         } finally {
    //             if (active) setLoading(false);
    //         }
    //     };

    //     loadJobs();

    //     return () => {
    //         active = false;
    //     };
    // }, []);

    if (loading) return <div className="p-8">🔄 Loading job listings...</div>;
    if (error) return <div className="p-8 text-red-800">❌ {error}</div>;

    const toggleBtnClass = (active, disabled = false) => {
        if (disabled) {
            return 'text-[10px] px-2 py-0.5 rounded border border-gray-200 bg-gray-50 text-gray-400 cursor-not-allowed';
        }
        return active
            ? 'text-[10px] px-2 py-0.5 rounded border border-blue-700 bg-blue-600 text-white font-semibold hover:bg-blue-700 cursor-pointer'
            : 'text-[10px] px-2 py-0.5 rounded border border-gray-300 bg-gray-100 text-gray-800 hover:bg-gray-200 cursor-pointer';
    };

    return (
        // begin main app container
        <div className="fixed inset-0 flex font-sans overflow-hidden overflow-x-hidden m-0 p-0">
            {/* Left Sidebar */}
            <div className="w-[350px] shrink-0 border-r border-gray-200 bg-gray-400 overflow-y-auto max-h-screen relative flex flex-col">

                <div className="flex flex-col gap-1 top-0 p-4 sticky bg-white z-10 shadow-md border-b border-gray-200">

                    {/* Tools bar */}
                    <div className="flex justify-between items-center w-full m-0 box-border px-2 py-1 bg-gray-500 border border-gray-300 shadow-md">
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                handleRunEmailScan();
                            }}
                            className="border rounded cursor-pointer border-gray-300 text-[10px] px-2 py-0.5 bg-white text-gray-800 hover:bg-gray-100"
                        >
                            Scan Emails
                        </button>

                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                handleRunEmailAppliedScan();
                            }}
                            className="border rounded cursor-pointer border-gray-300 text-[10px] px-2 py-0.5 bg-white text-gray-800 hover:bg-gray-100"
                        >
                            Scan Applied
                        </button>

                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                handleRunJobListingScan();
                            }}
                            className="border rounded cursor-pointer border-gray-300 text-[10px] px-2 py-0.5 bg-white text-gray-800 hover:bg-gray-100"
                        >
                            Scan Job Listings
                        </button>
                    </div>

                    {/* New bar underneath scan tools: Refresh, Bottom, Top */}
                    <div className="flex justify-between items-center w-full box-border m-0 px-2 py-1 bg-gray-500 border border-gray-300 rounded shadow-sm">
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                fetchJobs();
                            }}
                            className="border rounded cursor-pointer border-gray-300 text-[10px] px-2 py-0.5 bg-white text-gray-800 hover:bg-gray-100"
                        >
                            Refresh
                        </button>

                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                handleScrollToTop();
                            }}
                            className="border rounded cursor-pointer border-gray-300 text-[10px] px-2 py-0.5 bg-white text-gray-800 hover:bg-gray-100"
                        >
                            Top
                        </button>

                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                handleScrollToBottom();
                            }}
                            className="border rounded cursor-pointer border-gray-300 text-[10px] px-2 py-0.5 bg-white text-gray-800 hover:bg-gray-100"
                        >
                            Bottom
                        </button>

                        
                    </div>

                    <h2
                        style={{ color: '#111827' }}
                        className="text-[#111] font-bold text-[14px] m-0 mb-2"
                    >
                        💼 Job Listings ({filteredAndSortedJobs.length}/{jobs.length})
                    </h2>

                    <div>
                        {/* Grouping Toggle Options */}
                        <div className="flex flex-col gap-1.5 mt-2">
                            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={excludeAppliedBefore}
                                    onChange={(e) => setExcludeAppliedBefore(e.target.checked)}
                                />
                                <span>Exclude applied-before JDs</span>
                            </label>

                            <br />

                            <label className="text-xs text-gray-700 flex items-center gap-1.5 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={groupByCompany}
                                    onChange={(e) => handleGroupByCompanyChange(e.target.checked)}
                                    className="rounded border-gray-300 text-cyan-600 focus:ring-cyan-500"
                                />
                                <span>Group by Company</span>
                            </label>
                            <label className="text-xs text-gray-700 flex items-center gap-1.5 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={groupByCompanyAndTitle}
                                    onChange={(e) => handleGroupByCompanyAndTitleChange(e.target.checked)}
                                    className="rounded border-gray-300 text-cyan-600 focus:ring-cyan-500"
                                />
                                <span>Group by Company & Job Title</span>
                            </label>
                            <label className="text-xs text-gray-700 flex items-center gap-1.5 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={groupByCompanyThenTitle}
                                    onChange={(e) => handleGroupByCompanyThenTitleChange(e.target.checked)}
                                    className="rounded border-gray-300 text-cyan-600 focus:ring-cyan-500"
                                />
                                <span>Group by Company → Job Title</span>
                            </label>
                        </div>

                        <div className="justify-start flex gap-2 mt-2">
                            <button
                                onClick={expandAll}
                                className="text-[10px] text-red-600 hover:underline cursor-pointer bg-transparent border-none"
                            >
                                Expand All
                            </button>

                            <button
                                onClick={collapseAll}
                                className="text-[10px] text-red-600 hover:underline cursor-pointer bg-transparent border-none"
                            >
                                Collapse All
                            </button>
                        </div>
                    </div>

                    {/* Search Input */}
                    <input
                        type="text"
                        placeholder="Search title, company, location..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full box-border outline-none border border-gray-300 rounded px-3 py-1.5 bg-white text-neutral-800 text-xs"
                    />

                    {/* Filter Controls Row */}
                    <div className="flex gap-2">
                        {/* Location Checkbox Dropdown Container */}
                        <div className="relative flex-1" ref={locationDropdownRef}>
                            <button
                                type="button"
                                onClick={() => setIsLocationDropdownOpen(!isLocationDropdownOpen)}
                                className="w-full p-1 border border-gray-300 rounded bg-white text-gray-800 text-xs text-left truncate cursor-pointer flex justify-between items-center"
                            >
                                <span>
                                    {locationFilter.length === 0
                                        ? `Locations (${uniqueLocations.length})`
                                        : locationFilter.length === uniqueLocations.length
                                        ? 'All Locations'
                                        : `Locations (${locationFilter.length})`}
                                </span>
                                <span>▼</span>
                            </button>

                            {isLocationDropdownOpen && (
                                <div className="absolute left-0 right-0 mt-1 bg-white border border-gray-300 rounded shadow-lg z-20 p-2 max-h-48 overflow-y-auto text-xs">
                                    <div className="flex justify-between pb-1 mb-1 border-b border-gray-200 text-[10px]">
                                        <button
                                            type="button"
                                            onClick={() => setLocationFilter(uniqueLocations)}
                                            className="text-blue-600 hover:underline cursor-pointer bg-transparent border-none"
                                        >
                                            Select All
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setLocationFilter([])}
                                            className="text-red-600 hover:underline cursor-pointer bg-transparent border-none"
                                        >
                                            Clear All
                                        </button>
                                    </div>

                                    <div className="border-b border-gray-100 pb-1 mb-1">
                                        <label className="flex items-center gap-2 py-1 px-1 hover:bg-gray-50 cursor-pointer font-medium text-blue-700">
                                            <input
                                                type="checkbox"
                                                checked={locationFilter.length === uniqueLocations.length}
                                                onChange={(e) => {
                                                    if (e.target.checked) setLocationFilter(uniqueLocations);
                                                    else setLocationFilter([]);
                                                }}
                                                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                            />
                                            <span>All Locations</span>
                                        </label>

                                        <label className="flex items-center gap-2 py-1 px-1 hover:bg-gray-50 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={(() => {
                                                    const remoteLocs = uniqueLocations.filter((loc) =>
                                                        loc.toLowerCase().includes('remote')
                                                    );
                                                    return (
                                                        remoteLocs.length > 0 &&
                                                        remoteLocs.every((l) => locationFilter.includes(l))
                                                    );
                                                })()}
                                                onChange={(e) => {
                                                    const remoteLocs = uniqueLocations.filter((loc) =>
                                                        loc.toLowerCase().includes('remote')
                                                    );
                                                    if (e.target.checked) {
                                                        setLocationFilter(remoteLocs);
                                                    } else {
                                                        setLocationFilter(
                                                            locationFilter.filter(
                                                                (l) => !l.toLowerCase().includes('remote')
                                                            )
                                                        );
                                                    }
                                                }}
                                                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                            />
                                            <span>Remote Only</span>
                                        </label>

                                        <label className="flex items-center gap-2 py-1 px-1 hover:bg-gray-50 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={uniqueLocations
                                                    .filter((loc) => !loc.toLowerCase().includes('remote'))
                                                    .every((l) => locationFilter.includes(l))}
                                                onChange={(e) => {
                                                    const onsiteLocs = uniqueLocations.filter(
                                                        (loc) => !loc.toLowerCase().includes('remote')
                                                    );
                                                    if (e.target.checked) {
                                                        setLocationFilter([
                                                            ...new Set([...locationFilter, ...onsiteLocs]),
                                                        ]);
                                                    } else {
                                                        setLocationFilter(
                                                            locationFilter.filter((l) =>
                                                                l.toLowerCase().includes('remote')
                                                            )
                                                        );
                                                    }
                                                }}
                                                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                            />
                                            <span>On-site / Hybrid</span>
                                        </label>
                                    </div>

                                    {uniqueLocations.map((loc) => {
                                        const isChecked = locationFilter.includes(loc);
                                        return (
                                            <label
                                                key={loc}
                                                className="flex items-center gap-2 py-1 px-1 hover:bg-gray-50 cursor-pointer"
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={isChecked}
                                                    onChange={(e) => {
                                                        if (e.target.checked) {
                                                            setLocationFilter([...locationFilter, loc]);
                                                        } else {
                                                            setLocationFilter(
                                                                locationFilter.filter((l) => l !== loc)
                                                            );
                                                        }
                                                    }}
                                                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                                />
                                                <span className="truncate text-gray-700">{loc}</span>
                                            </label>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* US Eligible Filter */}
                        <select
                            value={usEligibleFilter}
                            onChange={(e) => setUsEligibleFilter(e.target.value)}
                            className="p-1 border border-gray-300 rounded bg-white text-gray-800 text-xs w-24 min-w-0 truncate"
                        >
                            <option value="all">US Eligible: All</option>
                            <option value="yes">US Eligible: Yes</option>
                            <option value="no">US Eligible: No</option>
                        </select>
                    </div>

                    {/* Filter Controls Row */}
                    <div className="flex gap-2">
                        {/* Platform Checkbox Dropdown Container */}
                        <div className="relative flex-1" ref={platformDropdownRef}>
                            <button
                                type="button"
                                onClick={() => setIsPlatformDropdownOpen(!isPlatformDropdownOpen)}
                                className="w-full p-1 border border-gray-300 rounded bg-white text-gray-800 text-xs text-left truncate cursor-pointer flex justify-between items-center"
                            >
                                <span>
                                    {platformFilter.length === 0
                                        ? `Platforms (${uniquePlatforms.length})`
                                        : platformFilter.length === uniquePlatforms.length
                                        ? 'All Platforms'
                                        : `Platforms (${platformFilter.length})`}
                                </span>
                                <span>▼</span>
                            </button>

                            {isPlatformDropdownOpen && (
                                <div className="absolute left-0 right-0 mt-1 bg-white border border-gray-300 rounded shadow-lg z-20 p-2 max-h-48 overflow-y-auto text-xs">
                                    <div className="flex justify-between pb-1 mb-1 border-b border-gray-200 text-[10px]">
                                        <button
                                            type="button"
                                            onClick={() => setPlatformFilter(uniquePlatforms)}
                                            className="text-blue-600 hover:underline cursor-pointer bg-transparent border-none"
                                        >
                                            Select All
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setPlatformFilter([])}
                                            className="text-red-600 hover:underline cursor-pointer bg-transparent border-none"
                                        >
                                            Clear All
                                        </button>
                                    </div>

                                    {uniquePlatforms.map((plat) => {
                                        const isChecked = platformFilter.includes(plat);
                                        return (
                                            <label
                                                key={plat}
                                                className="flex items-center gap-2 py-1 px-1 hover:bg-gray-50 cursor-pointer"
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={isChecked}
                                                    onChange={(e) => {
                                                        if (e.target.checked) {
                                                            setPlatformFilter([...platformFilter, plat]);
                                                        } else {
                                                            setPlatformFilter(
                                                                platformFilter.filter((p) => p !== plat)
                                                            );
                                                        }
                                                    }}
                                                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                                />
                                                <span className="truncate text-gray-700">{plat}</span>
                                            </label>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Status Dropdown Filter */}
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="p-1 border border-gray-300 rounded bg-white text-gray-800 text-xs w-24 min-w-0 truncate"
                        >
                            <option value="all">All({jobs.length})</option>
                            {jobStatuses.map((statusObj) => (
                                <option key={statusObj.value} value={statusObj.value}>
                                    {statusObj.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Company Filter */}
                    <div className="flex gap-2">
                        <div className="relative flex-1" ref={companyDropdownRef}>
                            <button
                                type="button"
                                onClick={() => setIsCompanyDropdownOpen(!isCompanyDropdownOpen)}
                                className="w-full p-1 border border-gray-300 rounded bg-white text-gray-800 text-xs text-left truncate cursor-pointer flex justify-between items-center"
                            >
                                <span>
                                    {companyFilter.length === 0
                                        ? `Companies (${uniqueCompanies.length})`
                                        : companyFilter.length === uniqueCompanies.length
                                        ? 'All Companies'
                                        : `Companies (${companyFilter.length})`}
                                </span>
                                <span>▼</span>
                            </button>

                            {isCompanyDropdownOpen && (
                                <div className="absolute left-0 right-0 mt-1 bg-white border border-gray-300 rounded shadow-lg z-20 p-2 max-h-48 overflow-y-auto text-xs">
                                    <div className="flex justify-between pb-1 mb-1 border-b border-gray-200 text-[10px]">
                                        <button
                                            type="button"
                                            onClick={() => setCompanyFilter(uniqueCompanies)}
                                            className="text-blue-600 hover:underline cursor-pointer bg-transparent border-none"
                                        >
                                            Select All
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setCompanyFilter([])}
                                            className="text-red-600 hover:underline cursor-pointer bg-transparent border-none"
                                        >
                                            Clear All
                                        </button>
                                    </div>

                                    {uniqueCompanies.map((comp) => {
                                        const isChecked = companyFilter.includes(comp);
                                        return (
                                            <label
                                                key={comp}
                                                className="flex items-center gap-2 py-1 px-1 hover:bg-gray-50 cursor-pointer"
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={isChecked}
                                                    onChange={(e) => {
                                                        if (e.target.checked) {
                                                            setCompanyFilter([...companyFilter, comp]);
                                                        } else {
                                                            setCompanyFilter(
                                                                companyFilter.filter((c) => c !== comp)
                                                            );
                                                        }
                                                    }}
                                                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                                />
                                                <span className="truncate text-gray-700">{comp}</span>
                                            </label>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Needs Review Toggle under Companies */}
                    <div className="flex items-center justify-between px-0.5 -mt-1">
                        <label className="inline-flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={!!needsReviewOnly}
                                onChange={(e) => setNeedsReviewOnly(e.target.checked)}
                                className="rounded border-gray-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                            />
                            <span>Needs Review</span>
                        </label>
                        <span className="text-[10px] text-gray-500">
                            (
                            {
                                jobs.filter(
                                    (j) =>
                                        (j.company || '').trim().toLowerCase() === 'needs review'
                                ).length
                            }
                            )
                        </span>
                    </div>

                    {/* Keyword filtering section in sidebar */}
                    <div className="flex flex-col gap-1 my-1">
                        <div className="flex flex-col gap-0.5 mb-0">
                            <div className="flex justify-between items-center">
                                <label className="text-[10px] font-bold text-gray-600">
                                    General Keywords:
                                </label>

                                <select
                                    value={keywordMatchMode}
                                    onChange={(e) => setKeywordMatchMode(e.target.value)}
                                    className="text-[10px] border border-gray-300 rounded px-1 py-0.5 bg-white text-gray-700 cursor-pointer"
                                >
                                    <option value="any">Match: Any</option>
                                    <option value="all">Match: All</option>
                                </select>
                            </div>

                            <TagInput
                                tags={generalKeywords}
                                onAddTag={(tag) => setGeneralKeywords((prev) => [...prev, tag])}
                                onRemoveTag={(tag) =>
                                    setGeneralKeywords((prev) => prev.filter((t) => t !== tag))
                                }
                                placeholder="Include keywords..."
                                accentColor="#0066cc"
                            />
                        </div>

                        <div className="flex flex-col gap-0.5 -mt-[5px]">
                            <label className="text-[10px] font-bold text-red-600 text-left">
                                Exclude Keywords (Removes):
                            </label>

                            <TagInput
                                tags={removeKeywords}
                                onAddTag={(tag) => setRemoveKeywords((prev) => [...prev, tag])}
                                onRemoveTag={(tag) =>
                                    setRemoveKeywords((prev) => prev.filter((t) => t !== tag))
                                }
                                placeholder="Type to exclude..."
                                accentColor="#dc2626"
                            />
                        </div>

                        {/* Expandable Location Exclusion List after Exclude Keywords */}
                        <div className="flex flex-col gap-0.5 mt-0.5">
                            <button
                                type="button"
                                onClick={() => setIsExcludedLocationsOpen((prev) => !prev)}
                                className="flex items-center justify-between text-[10px] font-bold text-red-600 text-left bg-transparent border-none p-0 cursor-pointer"
                            >
                                <span>
                                    Locations
                                    {excludeLocations.length > 0 ? ` (${excludeLocations.length})` : ''}
                                </span>
                                <span>{isExcludedLocationsOpen ? '▲' : '▼'}</span>
                            </button>

                            {isExcludedLocationsOpen && (
                                <TagInput
                                    tags={excludeLocations}
                                    onAddTag={(tag) => setExcludeLocations((prev) => [...prev, tag])}
                                    onRemoveTag={(tag) =>
                                        setExcludeLocations((prev) => prev.filter((t) => t !== tag))
                                    }
                                    placeholder="Exclude location..."
                                    accentColor="#dc2626"
                                />
                            )}
                        </div>
                    </div>

                    {/* Sort Controls */}
                    <div className="flex items-center gap-4 text-xs pb-1">
                        <label htmlFor="sort-select" className="font-bold text-gray-600">
                            Sort by:
                        </label>

                        <select
                            id="sort-select"
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                            className="flex-1 py-1 px-2 border rounded border-gray-300 bg-white text-xs text-neutral-800 cursor-pointer"
                        >
                            <option value="date-desc">Oldest Date</option>
                            <option value="date-asc">Newest Date</option>
                            <option value="company-asc">Company Name (A-Z)</option>
                            <option value="company-desc">Company Name (Z-A)</option>
                            <option value="platform-asc">Platform (A-Z)</option>
                            <option value="platform-desc">Platform (Z-A)</option>
                            <option value="status">Status (A-Z)</option>
                        </select>
                    </div>

                    {/* Header Toggle Buttons + Reset */}
                    <div className="flex items-center justify-between gap-2 w-full mt-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                                type="button"
                                onClick={handleToggleAllHeaders}
                                disabled={!groupByCompany && !groupByCompanyThenTitle}
                                className={toggleBtnClass(
                                    isAllCollapsed,
                                    !groupByCompany && !groupByCompanyThenTitle
                                )}
                            >
                                Toggle All
                            </button>
                            <button
                                type="button"
                                onClick={handleToggleCompanyHeaders}
                                disabled={!groupByCompany && !groupByCompanyThenTitle}
                                className={toggleBtnClass(
                                    isCompanyCollapsed,
                                    !groupByCompany && !groupByCompanyThenTitle
                                )}
                            >
                                Toggle Company
                            </button>
                            <button
                                type="button"
                                onClick={handleToggleTitleHeaders}
                                disabled={!groupByCompanyThenTitle}
                                className={toggleBtnClass(
                                    isTitleCollapsed,
                                    !groupByCompanyThenTitle
                                )}
                            >
                                Toggle Title
                            </button>
                        </div>

                        <button className="cursor-pointer text-xs shrink-0" onClick={handleReset}>
                            Reset
                        </button>
                    </div>
                </div>
            </div>

            {/* Mid bar, listings content */}
            <div className="w-[350px] shrink-0 border-r border-gray-200 bg-gray-400 overflow-y-auto max-h-screen relative flex flex-col">
                <div className="w-[350px] shrink-0 border-r border-gray-200 bg-gray-400 h-screen flex flex-col">
                    <List
                        listRef={listRef}
                        rowComponent={Row}
                        rowCount={rows.length}
                        rowHeight={rowHeight}
                        rowProps={{
                            rows,
                            selectedJob,
                            setSelectedJob,
                            handleDeleteJob,
                            handleApplyJob,
                            handleToggleBookmark,
                            toggleCompanyCollapse,
                            getMsgIdColor,
                            getDateGradationColor,
                            getPlatformColor,
                            duplicateCounts,
                            appliedCompaniesSet,
                            appliedRolesSet,
                        }}
                        style={{ height: '100%' }}
                    />
                </div>
            </div>

            {/* Right Content Area, right side*/}
            {/* <div className="flex-1 flex flex-col p-8 overflow-y-auto h-full min-w-0 box-border"> */}
            {/* <div> */}
            <div className="flex-1 flex flex-col p-6 overflow-y-auto h-full min-w-0 box-border bg-gray-1000">
                {/* 
                    general stats, 

                    applied this week, 
                    applied last week, 

                    number of jobs this month, 
                    applied this month, 
                    responses this month, 
                    declined this month, 
                    deleted this month,

                    response recieved,
                */}


                
                <div className="box-border p-8 min-w-0 bg-gray-800 border border-gray-200 my-4">
                    <h1>Logs</h1>
                    {logsError && <p className="text-red-400 text-xs mt-1">{logsError}</p>}

                    
                    {jobLogsSummary && (
                        <div className='text-left'>
                            <ul>
                                <li><strong>Files</strong></li>
                                {Object.entries(jobLogsSummary.logListings).map(([key, value]) => (
                                    
                                    <li key={key} className="mb-1 break-all">
                                            {value}
                                    </li>
                                ))}

                                { jobLogsSummary.logSummary && (
                                        <li key="logSummary" className="mb-1 break-all mt-4">
                                            <strong>Log Summary:</strong><br />       
                                                <pre>
                                                    {jobLogsSummary.logSummary}
                                                </pre>
                                        </li>
                                    )
                                }
                            </ul>
                        </div>
                    )}


                </div>

                
                <div className="shrink-0 box-border p-8 min-w-0 bg-gray-800 border border-gray-200">
                    <h1>JD Data</h1>

                    { selectedJob && (
                        <div  className='text-left'>
                            <ul>
                                {Object.entries(selectedJob).map(([key, value]) => (
                                    
                                    <li key={key} className="mb-1 break-all">
                                        <strong>{key}:</strong><br />

                                        "{typeof value === 'object' && value !== null
                                            ? JSON.stringify(value)
                                            : (value ?? 'N/A')}"
                                    </li>
                                ))}
                            </ul>

                            
                        </div>
                    )}
                </div>

                                <div className="box-border p-8 min-w-0 bg-gray-800 border border-gray-200">
                    <h1>Statistics 1</h1>
                    {statsError && <p className="text-red-400 text-xs mt-1">{statsError}</p>}

                    {jobsStatsData && (
                        <div className="text-left">
                            <ul className="space-y-1.5">
                                {Object.entries(jobsStatsData).map(([key, value]) => (
                                    <li key={key} className="break-words">
                                        <strong>{key}:</strong>{' '}
                                        {value === null || value === undefined ? (
                                            <span className="text-gray-400">N/A</span>
                                        ) : Array.isArray(value) ? (
                                            <ul className="ml-4 mt-1 list-disc space-y-1">
                                                {value.map((item, idx) => (
                                                    <li key={idx} className="break-words">
                                                        {item === null || item === undefined ? (
                                                            <span className="text-gray-400">N/A</span>
                                                        ) : typeof item === 'object' ? (
                                                            <ul className="ml-4 mt-1 border-l border-gray-600 pl-3 space-y-1">
                                                                {Object.entries(item).map(([subKey, subVal]) => (
                                                                    <li key={subKey} className="break-words">
                                                                        <strong className="text-gray-300">{subKey}:</strong>{' '}
                                                                        {typeof subVal === 'object' && subVal !== null ? (
                                                                            <span className="font-mono text-xs text-white">
                                                                                {JSON.stringify(subVal)}
                                                                            </span>
                                                                        ) : (
                                                                            <span className="font-mono text-xs text-white">
                                                                                {String(subVal ?? 'N/A')}
                                                                            </span>
                                                                        )}
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        ) : (
                                                            <span className="font-mono text-xs text-white">
                                                                {String(item)}
                                                            </span>
                                                        )}
                                                    </li>
                                                ))}
                                            </ul>
                                        ) : typeof value === 'object' ? (
                                            <ul className="ml-4 mt-1 border-l border-gray-600 pl-3 space-y-1">
                                                {Object.entries(value).map(([subKey, subVal]) => (
                                                    <li key={subKey} className="break-words">
                                                        <strong className="text-gray-300">{subKey}:</strong>{' '}
                                                        {Array.isArray(subVal) ? (
                                                            <ul className="ml-4 mt-1 list-disc space-y-1">
                                                                {subVal.map((item, idx) => (
                                                                    <li key={idx} className="break-words">
                                                                        {typeof item === 'object' && item !== null ? (
                                                                            <span className="font-mono text-xs text-white">
                                                                                {JSON.stringify(item)}
                                                                            </span>
                                                                        ) : (
                                                                            <span className="font-mono text-xs text-white">
                                                                                {String(item ?? 'N/A')}
                                                                            </span>
                                                                        )}
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        ) : typeof subVal === 'object' && subVal !== null ? (
                                                            <ul className="ml-4 mt-1 border-l border-gray-600 pl-3 space-y-1">
                                                                {Object.entries(subVal).map(([deepKey, deepVal]) => (
                                                                    <li key={deepKey} className="break-words">
                                                                        <strong className="text-gray-300">{deepKey}:</strong>{' '}
                                                                        <span className="font-mono text-xs text-white">
                                                                            {typeof deepVal === 'object' && deepVal !== null
                                                                                ? JSON.stringify(deepVal)
                                                                                : String(deepVal ?? 'N/A')}
                                                                        </span>
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        ) : (
                                                            <span className="font-mono text-xs text-white">
                                                                {String(subVal ?? 'N/A')}
                                                            </span>
                                                        )}
                                                    </li>
                                                ))}
                                            </ul>
                                        ) : (
                                            <span className="font-mono text-xs text-white">{String(value)}</span>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>



                {/* {selectedJob ? (
                    // <div className="flex flex-col h-full">
                    //     <div style={{ marginBottom: '6px' }}>
                    //         <h1
                    //             style={{ fontSize: '28px', lineHeight: '1.5' }}
                    //             className="font-bold break-words mb-4"
                    //         >
                    //             {selectedJob.title || 'Untitled Role'}
                    //         </h1>

                    //         <button
                    //             onClick={(e) => {
                    //                 e.stopPropagation();
                    //                 handleDeleteJob(selectedJob._id);
                    //             }}
                    //             className="mb-3 cursor-pointer bg-red-50 text-red-700 border border-red-200 rounded px-3 py-1.5 text-sm hover:bg-red-100 mb-2"
                    //         >
                    //             Delete Job 🗑️
                    //         </button>

                    //         <hr className="border-[0.5px] border-gray-200 my-6" />

                    //         <p className="text-[1.2rem]">
                    //             <strong>Company:</strong> {selectedJob.company || 'N/A'}
                    //         </p>

                    //         <p>
                    //             <strong>Platform:</strong> {selectedJob.platform || 'N/A'}
                    //         </p>

                    //         <p>
                    //             <strong>Location:</strong> {selectedJob.location || 'N/A'}
                    //         </p>

                    //         <p>
                    //             <strong>Compensation:</strong> {selectedJob.comp || 'Not specified'}
                    //         </p>
                    //     </div>

                    //     <div className="flex flex-col gap-2.5 mt-4 mb-6 items-center">
                    //         {selectedJob.gmail_link && (
                    //             <div>
                    //                 <a
                    //                     href={selectedJob.gmail_link}
                    //                     target="_blank"
                    //                     rel="noopener noreferrer"
                    //                     style={{ backgroundColor: '#ea4335', color: '#fff' }}
                    //                     className="inline-block box-border text-center py-1.5 px-3 rounded no-underline font-bold text-[13px] w-40 mb-2"
                    //                 >
                    //                     Open in Gmail ✉️
                    //                 </a>
                    //             </div>
                    //         )}

                    //         {selectedJob.url && (
                    //             <div>
                    //                 <a
                    //                     href={
                    //                         (selectedJob.platform?.toLowerCase() || '').includes(
                    //                             'ziprecruiter'
                    //                         )
                    //                             ? selectedJob.url.split('?')[0]
                    //                             : selectedJob.url
                    //                     }
                    //                     target="_blank"
                    //                     rel="noopener noreferrer"
                    //                     style={{ backgroundColor: '#0066cc', color: '#fff' }}
                    //                     className="inline-block box-border text-center py-1.5 px-3 rounded no-underline font-bold text-[13px] w-40 mb-2"
                    //                 >
                    //                     Open in new tab ↗
                    //                 </a>

                    //                 {(selectedJob.platform?.toLowerCase() || '').includes(
                    //                     'ziprecruiter'
                    //                 ) && (
                    //                     <div className="text-[12px] mt-1 w-100">
                    //                         <span>{selectedJob.url || ''}</span>
                    //                         <br />
                    //                         <br />
                    //                         <span>{selectedJob.url.split('?')[1] || ''}</span>
                    //                     </div>
                    //                 )}
                    //             </div>
                    //         )}
                    //     </div>

                    //     <div className="border border-gray-200 rounded-lg overflow-hidden shadow-sm">
                    //         {!['linkedin', 'monster', 'ziprecruiter'].some((p) =>
                    //             (selectedJob.platform?.toLowerCase() || '').includes(p)
                    //         ) ? (
                    //             <iframe src={`${selectedJob.url}`} className="w-full h-screen block" />
                    //         ) : null}
                    //     </div>
                    // </div>
                ) : (
                    // <p className="text-gray-400">
                    //     Select a job from the list on the left to view details.
                    // </p>
                )} */}
            </div>

            {/* Confirmation Modal */}
            <ConfirmModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onConfirm={handleConfirmDelete}
                title="Confirm Deletion"
                message="Are you sure you want to remove this job listing? It will no longer appear in your active list."
            />

            {/* Scan Status Banner */}
            {scanMessage && (
                <div className="items-center text-white text-sm bg-[#333] fixed flex gap-4 z-[1000] py-3 px-5 rounded-lg left-1/2 -translate-x-1/2 bottom-5 shadow-lg">
                    <span>{scanMessage}</span>
                    <button
                        onClick={() => setScanMessage('')}
                        className="hover:bg-gray-600 bg-gray-700 text-white rounded cursor-pointer font-bold px-2 py-1 border-none text-xs"
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Unified Action Popup Banner */}
            {actionPopup && (
                <div className="items-center text-white text-sm bg-[#333] fixed flex gap-3 z-[1000] py-3 px-5 rounded-lg left-1/2 -translate-x-1/2 bottom-5 shadow-lg">
                    <span>
                        {actionPopup.message} ({actionPopup.count})
                    </span>
                    {actionPopup.undoIds && (
                        <button
                            onClick={handleUndoDelete}
                            className="hover:bg-blue-700 bg-blue-600 text-white rounded cursor-pointer font-bold px-3 py-1.5 border-none"
                        >
                            Undo
                        </button>
                    )}
                    <button
                        onClick={() => setActionPopup(null)}
                        className="hover:bg-gray-600 bg-gray-700 text-white rounded cursor-pointer font-bold px-2 py-1 border-none text-xs"
                    >
                        ✕
                    </button>
                </div>
            )}
        </div>
    );
}

export default App;