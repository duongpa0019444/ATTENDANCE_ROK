'use client';
import { useEffect, useState, useCallback, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { apiFetch } from '@/lib/api';

import 'react-datepicker/dist/react-datepicker.css';
import Select from 'react-select';
import DatePicker, { registerLocale, setDefaultLocale } from 'react-datepicker';
import { format, addDays, startOfWeek, setHours, setMinutes, parseISO } from 'date-fns';
import { vi } from 'date-fns/locale';
import { Calendar, Server as ServerIcon, Clock, Users, Plus, Trash2, Edit2, CheckCircle2, AlertTriangle, ShieldAlert, X, Maximize2, Minimize2, Bell, History, Filter, SlidersHorizontal, XCircle } from 'lucide-react';
import PageHistoryDrawer from '@/components/PageHistoryDrawer';
import { toast } from '@/components/ui/toast';
import { fetchWeekBoundary, fetchAdjacentWeekBoundary, getDayShortName, WeekBoundary } from '@/lib/week-cycle';

registerLocale('vi', vi);
setDefaultLocale('vi');

const formatWeekDayLabel = (nameOfDay: string) => {
  const cleanName = nameOfDay.toLowerCase().trim();
  if (cleanName.includes('chủ nhật') || cleanName.includes('cn') || cleanName.includes('sun')) return 'CN';
  if (cleanName.includes('hai') || cleanName.includes('mon') || cleanName.includes('t2') || cleanName.includes('2')) return 'T2';
  if (cleanName.includes('ba') || cleanName.includes('tue') || cleanName.includes('t3') || cleanName.includes('3')) return 'T3';
  if (cleanName.includes('tư') || cleanName.includes('tu') || cleanName.includes('wed') || cleanName.includes('t4') || cleanName.includes('4')) return 'T4';
  if (cleanName.includes('năm') || cleanName.includes('nam') || cleanName.includes('thu') || cleanName.includes('t5') || cleanName.includes('5')) return 'T5';
  if (cleanName.includes('sáu') || cleanName.includes('sau') || cleanName.includes('fri') || cleanName.includes('t6') || cleanName.includes('6')) return 'T6';
  if (cleanName.includes('bảy') || cleanName.includes('bay') || cleanName.includes('sat') || cleanName.includes('t7') || cleanName.includes('7')) return 'T7';
  return nameOfDay;
};

const selectStyles = {
  control: (base: any, state: any) => ({
    ...base,
    backgroundColor: '#0f172a',
    borderColor: state.isFocused ? '#22d3ee' : '#1e293b',
    color: 'white',
    minHeight: '40px',
    borderRadius: '8px',
    fontSize: '14px',
    boxShadow: state.isFocused ? '0 0 0 1px rgba(34, 211, 238, 0.5)' : 'none',
    '&:hover': { borderColor: state.isFocused ? '#22d3ee' : '#334155' }
  }),
  menu: (base: any) => ({
    ...base,
    backgroundColor: '#0f172a',
    border: '1px solid #1e293b',
    borderRadius: '8px',
    zIndex: 9999
  }),
  menuPortal: (base: any) => ({ ...base, zIndex: 9999 }),
  option: (base: any, state: any) => ({
    ...base,
    backgroundColor: state.isSelected ? '#0891b2' : state.isFocused ? '#1e293b' : 'transparent',
    color: 'white',
    fontSize: '14px',
    cursor: 'pointer',
    '&:active': { backgroundColor: '#0e7490' }
  }),
  multiValue: (base: any) => ({
    ...base,
    backgroundColor: '#1e293b',
    borderRadius: '6px',
  }),
  multiValueLabel: (base: any) => ({
    ...base,
    color: '#22d3ee',
  }),
  multiValueRemove: (base: any) => ({
    ...base,
    color: '#ef4444',
    '&:hover': {
      backgroundColor: '#f87171',
      color: 'white',
    },
  }),
  singleValue: (base: any) => ({ ...base, color: 'white' }),
  placeholder: (base: any) => ({ ...base, color: '#64748b' })
};

const getShiftDurationHours = (startTime: string, endTime: string) => {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  let diffMins = (eh * 60 + em) - (sh * 60 + sm);
  if (diffMins < 0) {
    // Over midnight (e.g. 23:00 to 02:00)
    diffMins += 24 * 60;
  }
  return diffMins / 60;
};

export default function ShiftsPage() {
  const [activeTab, setActiveTab] = useState<'matrix' | 'shifts' | 'servers'>('matrix');

  // Data States
  const [servers, setServers] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [selectedServerFilter, setSelectedServerFilter] = useState<string>('all');
  const [selectedUserFilter, setSelectedUserFilter] = useState<string>('all');
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isWeekLocked, setIsWeekLocked] = useState<boolean>(false);
  const [isCheckingWeekLock, setIsCheckingWeekLock] = useState<boolean>(false);

  // Selected Week Start Date & Dynamic Week Boundary
  const [selectedDate, setSelectedDate] = useState<Date>(startOfWeek(new Date(), { weekStartsOn: 1 }));
  const [weekBoundary, setWeekBoundary] = useState<WeekBoundary | null>(null);
  const [newShiftWeekEnd, setNewShiftWeekEnd] = useState<Date | null>(null);

  const syncSelectedWeekBoundary = useCallback(async (targetDate?: Date | string) => {
    const boundary = await fetchWeekBoundary(targetDate);
    if (boundary) {
      setWeekBoundary(boundary);
      setSelectedDate(parseISO(boundary.start_date));
      setNewShiftWeekEnd(parseISO(boundary.end_date));
    }
  }, []);

  useEffect(() => {
    syncSelectedWeekBoundary();
    const handleCycleUpdated = () => {
      syncSelectedWeekBoundary();
    };
    window.addEventListener('week-cycle-updated', handleCycleUpdated);
    return () => window.removeEventListener('week-cycle-updated', handleCycleUpdated);
  }, [syncSelectedWeekBoundary]);

  // System Settings state
  const [systemSettings, setSystemSettings] = useState<any>(null);

  // Dialog Open States
  const [isAssignDialogOpen, setIsAssignDialogOpen] = useState(false);
  const [isServerDialogOpen, setIsServerDialogOpen] = useState(false);
  const [isShiftDialogOpen, setIsShiftDialogOpen] = useState(false);

  // Active cell edit details
  const [activeCell, setActiveCell] = useState<{ shift: any; dateStr: string; userIds: string[] } | null>(null);

  // Form Creation States
  const [newServerName, setNewServerName] = useState('');
  const [newShift, setNewShift] = useState({
    server_ids: [] as string[],
    name: '',
    start_time: setHours(setMinutes(new Date(), 0), 8) as Date | null,
    week_start_date: selectedDate as Date | null,
  });

  // Week initialization Dialog state
  const [isInitWeekDialogOpen, setIsInitWeekDialogOpen] = useState(false);
  const [dialogWeekStr, setDialogWeekStr] = useState<string | null>(null);

  // Drag Fill Handle States
  const [dragStartCell, setDragStartCell] = useState<{ shift: any; dateStr: string; idx: number; userIds: string[] } | null>(null);
  const [dragCurrentIdx, setDragCurrentIdx] = useState<number | null>(null);

  // Right-click Context Menu state
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    shift: any;
  } | null>(null);

  useEffect(() => {
    const handleClose = () => setContextMenu(null);
    window.addEventListener('click', handleClose);
    return () => window.removeEventListener('click', handleClose);
  }, []);

  // Edit Shift Dialog States
  const [isEditShiftDialogOpen, setIsEditShiftDialogOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<any>(null);
  const [editShiftData, setEditShiftData] = useState({
    name: '',
    start_time: null as Date | null,
    server_ids: [] as string[],
  });

  // Automatically update newShift's week_start_date when selectedDate changes
  useEffect(() => {
    setNewShift(prev => ({ ...prev, week_start_date: selectedDate }));
  }, [selectedDate]);

  const [menuPortalTarget, setMenuPortalTarget] = useState<HTMLElement | null>(null);
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

  // Excel Import & History States
  const [isImporting, setIsImporting] = useState(false);
  const [historyDrawerType, setHistoryDrawerType] = useState<'SHIFTS' | 'SHIFT_MANAGEMENT' | 'SERVERS' | null>(null);
  const [activeHistoryPage, setActiveHistoryPage] = useState<'SHIFTS' | 'SHIFT_MANAGEMENT' | 'SERVERS'>('SHIFTS');

  useEffect(() => {
    if (historyDrawerType) {
      setActiveHistoryPage(historyDrawerType);
    }
  }, [historyDrawerType]);
  const [excelUnmappedNames, setExcelUnmappedNames] = useState<string[]>([]);
  const [excelUserMap, setExcelUserMap] = useState<Record<string, string>>({});
  const [excelParsedData, setExcelParsedData] = useState<{
    week_start_date: string;
    fileName?: string;
    rawAssignments: Array<{
      serverName: string;
      shiftName: string;
      startTime: string;
      workDateStr: string;
      excelNames: string[];
    }>;
  } | null>(null);
  const [isMappingDialogOpen, setIsMappingDialogOpen] = useState(false);

  const cleanString = (str: string) => {
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '')
      .trim();
  };

  const findBestUserMatch = (excelName: string, dbUsers: any[]) => {
    const cleanedExcel = cleanString(excelName);
    if (!cleanedExcel) return null;

    // 1. Exact match by username or full name after cleaning
    for (const u of dbUsers) {
      if (cleanString(u.username) === cleanedExcel || cleanString(u.full_name) === cleanedExcel) {
        return u.id;
      }
    }

    // 2. Strict initial matching for dot-based names (e.g. M.Dương matches Mạnh Dương, not Tùng Dương)
    if (excelName.includes('.')) {
      const parts = excelName.split('.');
      const initial = cleanString(parts[0] || '').charAt(0);
      const mainPart = cleanString(parts[1] || '');

      if (mainPart && initial) {
        for (const u of dbUsers) {
          const rawWords = u.full_name.trim().split(/\s+/).filter(Boolean);
          if (rawWords.length < 2) continue;

          const lastName = cleanString(rawWords[rawWords.length - 1]);
          if (lastName === mainPart) {
            const otherWords = rawWords.slice(0, -1);
            const matchesInitial = otherWords.some((w: string) => cleanString(w).startsWith(initial));
            if (matchesInitial) {
              return u.id;
            }
          }
        }
      }
    } else {
      // 3. Exact matching for names without dots
      for (const u of dbUsers) {
        const cleanedFull = cleanString(u.full_name);
        if (cleanedFull === cleanedExcel) {
          return u.id;
        }
      }
    }

    return null;
  };

  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 1. Kiểm tra định dạng đuôi file
    const fileExt = file.name.split('.').pop()?.toLowerCase();
    if (fileExt !== 'xlsx' && fileExt !== 'xls') {
      alert('Vui lòng chọn file Excel đúng định dạng (.xlsx hoặc .xls)');
      e.target.value = '';
      return;
    }

    setIsImporting(true); // Hiển thị preloader
    e.target.value = '';

    const xlsxModule = await import('xlsx');
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = xlsxModule.read(bstr, { type: 'binary', cellDates: true });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const rows = xlsxModule.utils.sheet_to_json<any[]>(ws, { header: 1, raw: false });

        if (rows.length < 2) {
          alert('File Excel không đúng cấu trúc (cần có ít nhất dòng ngày và 1 dòng ca).');
          setIsImporting(false);
          return;
        }

        const headerRow = rows[0];
        const dateCols: Array<{ colIdx: number; dateStr: string }> = [];
        
        // Expected dates based on selected week
        const expectedDates = Array.from({ length: 8 }).map((_, i) => addDays(selectedDate, i));

        headerRow.forEach((cell: any, idx: number) => {
          if (idx >= 2 && cell) {
            const expectedDate = expectedDates[idx - 2];
            if (!expectedDate) return;

            try {
              let parsedDate: Date | null = null;
              const cellStr = String(cell).trim();
              console.log(`[Excel Debug] Col ${idx}: raw cell =`, cell, "type =", typeof cell, "cellStr =", cellStr);
              
              if (cell instanceof Date) {
                const dateDMY = cell;
                // Swap day and month: cell.getMonth() + 1 becomes day, cell.getDate() becomes month
                const dateMDY = new Date(cell.getFullYear(), cell.getDate() - 1, cell.getMonth() + 1);
                
                if (format(dateDMY, 'yyyy-MM-dd') === format(expectedDate, 'yyyy-MM-dd')) {
                  parsedDate = dateDMY;
                } else if (format(dateMDY, 'yyyy-MM-dd') === format(expectedDate, 'yyyy-MM-dd')) {
                  parsedDate = dateMDY;
                } else {
                  parsedDate = dateDMY;
                }
              } else {
                // Match D/M/YYYY or D-M-YYYY
                const dmyMatch = cellStr.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
                if (dmyMatch) {
                  const d = parseInt(dmyMatch[1], 10);
                  const m = parseInt(dmyMatch[2], 10);
                  let y = parseInt(dmyMatch[3], 10);
                  if (y < 100) y += 2000;
                  
                  const dateDMY = new Date(y, m - 1, d);
                  const dateMDY = new Date(y, d - 1, m); // Swap day and month
                  
                  if (format(dateDMY, 'yyyy-MM-dd') === format(expectedDate, 'yyyy-MM-dd')) {
                    parsedDate = dateDMY;
                  } else if (format(dateMDY, 'yyyy-MM-dd') === format(expectedDate, 'yyyy-MM-dd')) {
                    parsedDate = dateMDY;
                  } else {
                    parsedDate = dateDMY;
                  }
                } else {
                  // Match YYYY-MM-DD
                  const ymdMatch = cellStr.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
                  if (ymdMatch) {
                    const y = parseInt(ymdMatch[1], 10);
                    const m = parseInt(ymdMatch[2], 10);
                    const d = parseInt(ymdMatch[3], 10);
                    parsedDate = new Date(y, m - 1, d);
                  } else {
                    const tempDate = new Date(cellStr);
                    if (!isNaN(tempDate.getTime())) {
                      parsedDate = tempDate;
                    }
                  }
                }
              }

              if (parsedDate && !isNaN(parsedDate.getTime())) {
                let y = parsedDate.getFullYear();
                if (y < 100) {
                  parsedDate.setFullYear(y + 2000);
                } else if (y >= 1900 && y < 2000) {
                  parsedDate.setFullYear(y + 100);
                }

                console.log(`[Excel Debug] Col ${idx} Parsed Date:`, parsedDate.toISOString(), "Formatted (yyyy-MM-dd):", format(parsedDate, 'yyyy-MM-dd'));

                dateCols.push({
                  colIdx: idx,
                  dateStr: format(parsedDate, 'yyyy-MM-dd')
                });
              }
            } catch (err) {
              console.error('Failed to parse date cell:', cell, err);
            }
          }
        });

        if (dateCols.length === 0) {
          alert('Không tìm thấy cột ngày hợp lệ ở dòng đầu tiên của Excel. Vui lòng kiểm tra lại cấu trúc file.');
          setIsImporting(false);
          return;
        }

        // Use dynamic week cycle boundaries for Excel import validation
        const weekStartDateStr = format(selectedDate, 'yyyy-MM-dd');
        const cycleEndStr = weekBoundary ? weekBoundary.end_date : format(addDays(selectedDate, 7), 'yyyy-MM-dd');
        const cycleStartTime = weekBoundary?.start_time || '07:00';
        const cycleEndTime = weekBoundary?.end_time || '06:59';

        const parsedAssignments: Array<{
          serverName: string;
          shiftName: string;
          startTime: string;
          workDateStr: string;
          excelNames: string[];
        }> = [];
        const uniqueNamesInExcel = new Set<string>();
        const skippedDateTimes = new Set<string>();

        for (let r = 1; r < rows.length; r++) {
          const row = rows[r];
          if (!row || row.length < 2) continue;

          const serverCell = String(row[0] || '').trim();
          let timeCell = String(row[1] || '').trim();

          if (!serverCell) continue;

          const cleanCell = serverCell.replace(/^sv\s*/i, '').trim();
          const serverMatch = cleanCell.match(/^([0-9+\s]+)(.*)$/);
          let serverName = cleanCell;
          let shiftName = '';
          if (serverMatch) {
            serverName = serverMatch[1].replace(/\s+/g, '');
            shiftName = serverMatch[2].trim();
          }

          if (timeCell.includes(':')) {
            const parts = timeCell.split(':');
            timeCell = `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
          } else {
            timeCell = '00:00';
          }

          dateCols.forEach(({ colIdx, dateStr }) => {
            const cellValue = String(row[colIdx] || '').trim();
            if (cellValue && !/^[x.\s]+$/i.test(cellValue)) {
              const nameList = cellValue
                .split(/[,/+\n]/)
                .map(n => n.replace(/\([^)]*\)/g, '').trim())
                .filter(Boolean);

              // Dynamic cycle check
              const isAfterStart = (dateStr > weekStartDateStr) || (dateStr === weekStartDateStr && timeCell >= cycleStartTime);
              const isBeforeEnd = (dateStr < cycleEndStr) || (dateStr === cycleEndStr && timeCell <= cycleEndTime);

              if (isAfterStart && isBeforeEnd) {
                nameList.forEach(n => uniqueNamesInExcel.add(n));
                parsedAssignments.push({
                  serverName,
                  shiftName,
                  startTime: timeCell,
                  workDateStr: dateStr,
                  excelNames: nameList,
                });
              } else {
                skippedDateTimes.add(`${format(parseISO(dateStr), 'dd/MM/yyyy')} ca ${timeCell}`);
              }
            }
          });
        }

        if (skippedDateTimes.size > 0) {
          alert(`Lưu ý: Trong file Excel có lịch không thuộc chu kỳ tuần đang chọn (${cycleStartTime} ${format(selectedDate, 'dd/MM')} → ${cycleEndTime} ${format(parseISO(cycleEndStr), 'dd/MM')}).\n\nCác ca bị bỏ qua: ${Array.from(skippedDateTimes).join(', ')}\n\nChỉ nhập các ca thuộc chu kỳ tuần hiện tại.`);
        }

        if (parsedAssignments.length === 0) {
          alert('Không có lịch làm việc nào trong file Excel thuộc chu kỳ tuần đang chọn. Vui lòng chọn đúng tuần trước khi import.');
          setIsImporting(false);
          return;
        }

        const initialMap: Record<string, string> = {};
        const unmapped: string[] = [];

        Array.from(uniqueNamesInExcel).forEach(name => {
          const matchedUserId = findBestUserMatch(name, users);
          if (matchedUserId) {
            initialMap[name] = matchedUserId;
          } else {
            unmapped.push(name);
          }
        });

        setExcelParsedData({
          week_start_date: weekStartDateStr,
          fileName: file.name,
          rawAssignments: parsedAssignments,
        });
        setExcelUserMap(initialMap);

        if (unmapped.length > 0) {
          setExcelUnmappedNames(unmapped);
          setIsImporting(false); // Tắt preloader để người dùng tương tác chọn map nhân viên
          setIsMappingDialogOpen(true);
        } else {
          submitExcelImport(weekStartDateStr, parsedAssignments, initialMap, file.name);
        }
      } catch (err) {
        console.error('Failed to parse Excel file:', err);
        alert('Lỗi đọc file Excel. Vui lòng kiểm tra định dạng.');
        setIsImporting(false);
      }
    };
    reader.readAsBinaryString(file);
  };

  const submitExcelImport = async (
    weekStartDate: string,
    rawAssignments: Array<{
      serverName: string;
      shiftName: string;
      startTime: string;
      workDateStr: string;
      excelNames: string[];
    }>,
    userMap: Record<string, string>,
    fileName?: string
  ) => {
    setIsImporting(true);
    try {
      const assignmentsPayload = [];
      for (const item of rawAssignments) {
        const userIds = item.excelNames
          .map(name => userMap[name])
          .filter(Boolean);

        if (userIds.length > 0) {
          assignmentsPayload.push({
            server_name: item.serverName,
            shift_name: item.shiftName,
            start_time: item.startTime,
            work_date: item.workDateStr,
            user_ids: userIds,
          });
        }
      }

      const res = await apiFetch(`${API_URL}/shifts/import-excel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          week_start_date: weekStartDate,
          file_name: fileName || excelParsedData?.fileName || 'lich_lam_viec.xlsx',
          assignments: assignmentsPayload,
        }),
      });

      if (res.ok) {
        setIsMappingDialogOpen(false);
        setExcelParsedData(null);
        setExcelUserMap({});
        setExcelUnmappedNames([]);
        toast.success('Nhập lịch Excel thành công!', 'Bảng phân ca đã được cập nhật thành công.');
        fetchData();
      } else {
        const errData = await res.json().catch(() => ({}));
        toast.error('Nhập lịch thất bại', errData.message || 'Lỗi server');
      }
    } catch (err) {
      console.error(err);
      toast.error('Lỗi kết nối khi nhập Excel.');
    } finally {
      setIsImporting(false);
    }
  };

  const [isCreatingUsers, setIsCreatingUsers] = useState(false);

  const handleAutoCreateUsers = async () => {
    setIsCreatingUsers(true);
    try {
      const createdMap = { ...excelUserMap };
      const newUsersList = [...users];

      for (const name of excelUnmappedNames) {
        if (createdMap[name]) continue;

        let baseUsername = cleanString(name);
        if (!baseUsername) baseUsername = 'user';

        let finalUsername = baseUsername;
        let count = 1;
        while (newUsersList.some(u => u.username === finalUsername)) {
          finalUsername = `${baseUsername}${count}`;
          count++;
        }

        const res = await apiFetch(`${API_URL}/users`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: finalUsername,
            full_name: name,
            role: 'STAFF',
            password: '123456789',
          })
        });

        if (res.ok) {
          const createdUser = await res.json();
          createdMap[name] = createdUser.id;
          newUsersList.push({
            id: createdUser.id,
            username: createdUser.username,
            full_name: createdUser.full_name,
            role: 'STAFF',
          });
        }
      }

      setUsers(newUsersList);
      setExcelUserMap(createdMap);
      setExcelUnmappedNames([]);
      alert('Đã tự động tạo các nhân sự mới thành công! Tiếp tục bấm "Xác nhận & Nhập lịch" để chốt phân lịch.');
    } catch (err) {
      console.error(err);
      alert('Gặp lỗi khi tự động tạo tài khoản nhân sự.');
    } finally {
      setIsCreatingUsers(false);
    }
  };

  useEffect(() => {
    setMenuPortalTarget(document.body);
  }, []);

  useEffect(() => {
    if (isFullscreen) {
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
    } else {
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen]);

  // Compute dynamic week days based on configured WeekCycle
  const totalDaysCount = weekBoundary ? weekBoundary.total_days : 7;
  const weekEndDate = weekBoundary ? parseISO(weekBoundary.end_date) : addDays(selectedDate, 7);
  const weekDays = Array.from({ length: totalDaysCount + 1 }).map((_, i) => addDays(selectedDate, i));

  // Helper: check if a shift+date combo belongs to the current dynamic week cycle
  const isShiftInCurrentWeek = useCallback((shift: any, day: Date): boolean => {
    const startTimeStr = weekBoundary?.start_time || '07:00';
    const endTimeStr = weekBoundary?.end_time || '06:59';
    const [bsh, bsm] = startTimeStr.split(':').map(Number);
    const [beh, bem] = endTimeStr.split(':').map(Number);

    const [sh, sm] = (shift.start_time || '00:00').split(':').map(Number);
    const cellDate = new Date(day);
    cellDate.setHours(sh, sm, 0, 0);

    const weekStart = new Date(selectedDate);
    weekStart.setHours(bsh, bsm, 0, 0);

    const weekEnd = new Date(weekEndDate);
    weekEnd.setHours(beh, bem, 59, 999);

    return cellDate >= weekStart && cellDate <= weekEnd;
  }, [selectedDate, weekEndDate, weekBoundary]);

  const getDatabaseWorkDate = useCallback((shift: any, day: Date): Date => {
    return day;
  }, []);

  const getNotificationTime = (startTimeStr: string, offsetMins: number) => {
    if (!startTimeStr) return '';
    try {
      const [h, m] = startTimeStr.split(':').map(Number);
      const date = new Date();
      date.setHours(h, m, 0, 0);
      const newDate = new Date(date.getTime() - offsetMins * 60 * 1000);
      return format(newDate, 'HH:mm');
    } catch (e) {
      return '';
    }
  };

  // Keep track of dismissed weeks in React memory (resets on page reload/F5)
  const dismissedWeeksRef = useRef<string[]>([]);

  const dismissWeek = useCallback((weekStr: string) => {
    if (!dismissedWeeksRef.current.includes(weekStr)) {
      dismissedWeeksRef.current.push(weekStr);
    }
  }, []);

  const handleCloseInitDialog = useCallback(() => {
    const startStr = dialogWeekStr || format(selectedDate, 'yyyy-MM-dd');
    dismissWeek(startStr);
    setIsInitWeekDialogOpen(false);
    setDialogWeekStr(null);
  }, [selectedDate, dialogWeekStr, dismissWeek]);

  const fetchData = useCallback(async () => {
    try {
      const startStr = format(selectedDate, 'yyyy-MM-dd');
      const endStr = weekBoundary ? weekBoundary.end_date : format(addDays(selectedDate, 7), 'yyyy-MM-dd');

      // Check lock status
      setIsCheckingWeekLock(true);
      let isLockedVal = false;
      try {
        const lockRes = await apiFetch(`${API_URL}/payroll/lock-status?start_date=${startStr}&end_date=${endStr}`);
        if (lockRes.ok) {
          const lockData = await lockRes.json();
          setIsWeekLocked(lockData.locked);
          isLockedVal = lockData.locked;
        }
      } catch (err) {
        console.error('Error checking week lock status:', err);
      } finally {
        setIsCheckingWeekLock(false);
      }

      const [serversRes, shiftsRes, usersRes, assignRes, settingsRes] = await Promise.all([
        apiFetch(`${API_URL}/servers`),
        apiFetch(`${API_URL}/shifts?week_start_date=${startStr}`),
        apiFetch(`${API_URL}/users`),
        apiFetch(`${API_URL}/shifts/assignments?start_date=${startStr}&end_date=${endStr}`),
        apiFetch(`${API_URL}/api/settings`).catch(() => null)
      ]);

      const sData = await serversRes.json();
      const shData = await shiftsRes.json();
      const uData = await usersRes.json();
      const aData = await assignRes.json();
      if (settingsRes && settingsRes.ok) {
        const settData = await settingsRes.json();
        setSystemSettings(settData);
      }

      // Sort shifts:
      // 1. By start_time (ascending)
      // 2. By server name (extracted first/smallest number) (ascending)
      // 3. By server name alphabetically
      const sortedShifts = [...shData].sort((a: any, b: any) => {
        const timeA = a.start_time || '00:00';
        const timeB = b.start_time || '00:00';
        if (timeA !== timeB) {
          return timeA.localeCompare(timeB);
        }
        
        const nameA = a.server?.name || '';
        const nameB = b.server?.name || '';
        
        const getMinNum = (name: string) => {
          const matches = name.match(/\d+/g);
          if (!matches || matches.length === 0) return Infinity;
          return Math.min(...matches.map(Number));
        };
        
        const valA = getMinNum(nameA);
        const valB = getMinNum(nameB);
        
        if (valA !== valB) {
          return valA - valB;
        }
        
        return nameA.localeCompare(nameB);
      });

      setServers(sData);
      setShifts(sortedShifts);
      setUsers(uData);
      setAssignments(aData);
    } catch (e) {
      console.error('Failed to fetch scheduling data:', e);
    }
  }, [API_URL, selectedDate, activeTab]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const dragStartCellRef = useRef<any>(null);
  dragStartCellRef.current = dragStartCell;
  const dragCurrentIdxRef = useRef<number | null>(null);
  dragCurrentIdxRef.current = dragCurrentIdx;

  useEffect(() => {
    const handleGlobalMouseUp = async () => {
      const startCell = dragStartCellRef.current;
      const currentIdx = dragCurrentIdxRef.current;

      if (!startCell || currentIdx === null) return;

      // Clear drag state immediately to prevent duplicate runs
      setDragStartCell(null);
      setDragCurrentIdx(null);

      if (startCell.idx === currentIdx) return;

      const minIdx = Math.min(startCell.idx, currentIdx);
      const maxIdx = Math.max(startCell.idx, currentIdx);

      const targetDays = [];
      for (let i = minIdx; i <= maxIdx; i++) {
        if (i === startCell.idx) continue;
        const targetDay = weekDays[i];
        if (isShiftInCurrentWeek(startCell.shift, targetDay)) {
          targetDays.push(targetDay);
        }
      }

      if (targetDays.length === 0) return;

      try {
        await Promise.all(
          targetDays.map((day) => {
            const targetDate = getDatabaseWorkDate(startCell.shift, day);
            const dateStr = format(targetDate, 'yyyy-MM-dd');
            return apiFetch(`${API_URL}/shifts/sync-assignments`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                shift_id: startCell.shift.id,
                work_date: dateStr,
                user_ids: startCell.userIds,
              })
            });
          })
        );
        fetchData();
      } catch (err) {
        console.error('Failed to fill/copy assignments:', err);
      }
    };

    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => {
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [weekDays, API_URL, fetchData, isShiftInCurrentWeek]);

  // Handle Server CRUD
  const handleCreateServer = async () => {
    if (!newServerName.trim()) return;
    try {
      const res = await apiFetch(`${API_URL}/servers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newServerName.trim() })
      });
      if (res.ok) {
        const createdName = newServerName.trim();
        setNewServerName('');
        setIsServerDialogOpen(false);
        fetchData();
        toast.success('Thêm Server thành công!', `Server ${createdName} đã được thêm vào danh sách.`);
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error('Không thể tạo server', err.message || 'Lỗi server');
      }
    } catch (e) {
      console.error(e);
      toast.error('Lỗi kết nối khi tạo server');
    }
  };

  const handleDeleteServer = async (id: string) => {
    if (!confirm('Bạn có chắc muốn xóa server này? Tất cả các ca và phân ca thuộc server này sẽ bị xóa!')) return;
    try {
      const res = await apiFetch(`${API_URL}/servers/${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchData();
        toast.success('Đã xóa Server thành công!');
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error('Không thể xóa server', err.message || 'Lỗi server');
      }
    } catch (e) {
      console.error(e);
      toast.error('Lỗi kết nối khi xóa server');
    }
  };

  // Handle Shift CRUD
  const handleCreateShift = async () => {
    if (newShift.server_ids.length === 0 || !newShift.start_time || !newShift.week_start_date) return;
    try {
      const res = await apiFetch(`${API_URL}/shifts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          server_ids: newShift.server_ids,
          name: newShift.name || undefined,
          start_time: format(newShift.start_time, 'HH:mm'),
          end_time: '',
          week_start_date: format(newShift.week_start_date, 'yyyy-MM-dd'),
        })
      });
      if (res.ok) {
        setNewShift({
          server_ids: [],
          name: '',
          start_time: setHours(setMinutes(new Date(), 0), 8),
          week_start_date: selectedDate,
        });
        setIsShiftDialogOpen(false);
        fetchData();
        toast.success('Thêm khung giờ ca thành công!');
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error('Không thể tạo ca làm', err.message || 'Lỗi server');
      }
    } catch (e) {
      console.error(e);
      toast.error('Lỗi kết nối khi tạo ca làm');
    }
  };

  const handleEditShiftClick = (shift: any) => {
    const [hours, minutes] = shift.start_time.split(':').map(Number);
    const timeDate = setHours(setMinutes(new Date(), minutes), hours);
    
    const serverName = shift.server?.name || '';
    let initialServerIds: string[] = [];
    if (serverName.includes('+')) {
      const names = serverName.split('+');
      initialServerIds = servers
        .filter((s: any) => names.includes(s.name))
        .map((s: any) => s.id);
    } else if (shift.server_id) {
      initialServerIds = [shift.server_id];
    }
    
    setEditingShift(shift);
    setEditShiftData({
      name: shift.name || '',
      start_time: timeDate,
      server_ids: initialServerIds,
    });
    setIsEditShiftDialogOpen(true);
  };

  const handleSaveShiftEdit = async () => {
    if (!editingShift || !editShiftData.start_time || editShiftData.server_ids.length === 0) return;
    try {
      const res = await apiFetch(`${API_URL}/shifts/${editingShift.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editShiftData.name || null,
          start_time: format(editShiftData.start_time, 'HH:mm'),
          server_ids: editShiftData.server_ids,
        })
      });
      if (res.ok) {
        setIsEditShiftDialogOpen(false);
        setEditingShift(null);
        fetchData();
        toast.success('Cập nhật ca làm thành công!');
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error('Không thể cập nhật ca làm', err.message || 'Lỗi server');
      }
    } catch (e) {
      console.error(e);
      toast.error('Lỗi kết nối khi cập nhật ca làm');
    }
  };

  const handleCloneWeek = async () => {
    try {
      const toWeekStr = format(selectedDate, 'yyyy-MM-dd');
      const endStr = weekBoundary ? weekBoundary.end_date : format(addDays(selectedDate, 7), 'yyyy-MM-dd');
      const prevBoundary = await fetchAdjacentWeekBoundary({ start_date: toWeekStr, end_date: endStr }, -1);
      const fromWeekStr = prevBoundary ? prevBoundary.start_date : format(addDays(selectedDate, -7), 'yyyy-MM-dd');

      const res = await apiFetch(`${API_URL}/shifts/clone-week`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from_week: fromWeekStr,
          to_week: toWeekStr,
        }),
      });

      if (res.ok) {
        const result = await res.json();
        if (result.success) {
          handleCloseInitDialog();
          fetchData();
          toast.success('Sao chép lịch thành công!', 'Đã sao chép lịch phân ca từ tuần trước.');
        } else {
          toast.warning(result.message || 'Không có ca làm việc nào ở tuần trước để sao chép.');
          handleCloseInitDialog();
        }
      } else {
        toast.error('Lỗi khi sao chép lịch');
      }
    } catch (e) {
      console.error('Failed to clone week shifts:', e);
      toast.error('Lỗi kết nối khi sao chép lịch');
    }
  };

  const handleDeleteShift = async (id: string) => {
    if (!confirm('Bạn có chắc muốn xóa ca làm này? (Lịch sử phân ca và điểm danh liên quan sẽ bị xóa)')) return;
    try {
      const res = await apiFetch(`${API_URL}/shifts/${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchData();
        toast.success('Đã xóa ca làm thành công!');
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error('Không thể xóa ca làm', err.message || 'Lỗi server');
      }
    } catch (e) {
      console.error(e);
      toast.error('Lỗi kết nối khi xóa ca làm');
    }
  };

  const handleCellClick = (shift: any, date: Date) => {
    const targetDate = getDatabaseWorkDate(shift, date);
    const dateStr = format(targetDate, 'yyyy-MM-dd');
    const cellAssignments = assignments.filter(
      (a: any) => a.shift_id === shift.id && format(new Date(a.work_date), 'yyyy-MM-dd') === dateStr
    );
    const assignedUserIds = cellAssignments.map((a: any) => a.user_id);

    setActiveCell({
      shift,
      dateStr,
      userIds: assignedUserIds,
    });
    setIsAssignDialogOpen(true);
  };

  // Save cell assignments
  const handleSaveCellAssignments = async () => {
    if (!activeCell) return;
    try {
      const res = await apiFetch(`${API_URL}/shifts/sync-assignments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shift_id: activeCell.shift.id,
          work_date: activeCell.dateStr,
          user_ids: activeCell.userIds,
        })
      });
      if (res.ok) {
        setIsAssignDialogOpen(false);
        setActiveCell(null);
        fetchData();
        toast.success('Đã lưu phân ca thành công!');
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error('Không thể lưu phân ca', err.message || 'Lỗi server');
      }
    } catch (e) {
      console.error(e);
      toast.error('Lỗi kết nối khi lưu phân ca');
    }
  };

  // Weekly shifts summary per user
  const getWeeklySummary = () => {
    const summary: Record<string, { name: string; shiftCount: number }> = {};
    const visibleShiftIds = new Set(filteredShifts.map((s: any) => s.id));

    // Initialize summary with all STAFF role users
    users
      .filter((u: any) => u.role !== 'ADMIN')
      .forEach((u: any) => {
        summary[u.id] = { name: u.full_name, shiftCount: 0 };
      });

    // Populate summary with assignments within the active week scope and filters
    assignments.forEach((a: any) => {
      if (summary[a.user_id] && a.shift) {
        // Only count assignments for shifts that are currently visible/filtered
        if (!visibleShiftIds.has(a.shift_id)) {
          return;
        }

        // Filter by week days scope (isShiftInCurrentWeek logic)
        const workDate = new Date(a.work_date);
        const dateStr = format(workDate, 'yyyy-MM-dd');
        const isInCurrentWeek = weekDays.some(day => {
          return format(day, 'yyyy-MM-dd') === dateStr && isShiftInCurrentWeek(a.shift, day);
        });

        if (isInCurrentWeek) {
          summary[a.user_id].shiftCount += 1;
        }
      }
    });

    return Object.values(summary).sort((a, b) => b.shiftCount - a.shiftCount);
  };

  const staffOptions = users
    .filter((u: any) => u.role !== 'ADMIN')
    .map((u: any) => ({ value: u.id, label: u.full_name }));

  const serverOptions = servers
    .filter((s: any) => s.status === 'ACTIVE' && !s.name.includes('+'))
    .map((s: any) => ({ value: s.id, label: s.name }));

  const filteredShifts = shifts.filter((shift: any) => {
    // 1. Filter by Server
    if (selectedServerFilter !== 'all' && String(shift.server_id) !== selectedServerFilter) {
      return false;
    }
    
    // 2. Filter by User/Staff
    if (selectedUserFilter !== 'all') {
      const hasAssignmentForUser = assignments.some((a: any) => {
        const isSameShift = a.shift_id === shift.id;
        const isSameUser = String(a.user_id) === selectedUserFilter;
        const dateStr = format(new Date(a.work_date), 'yyyy-MM-dd');
        const isInWeek = weekDays.some(day => format(getDatabaseWorkDate(shift, day), 'yyyy-MM-dd') === dateStr);
        return isSameShift && isSameUser && isInWeek;
      });
      if (!hasAssignmentForUser) {
        return false;
      }
    }
    
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 p-6 font-sans selection:bg-cyan-500/30">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-slate-800 pb-5 gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-2">
              <span className="text-cyan-400">CYBER</span>_SCHEDULER
            </h1>
            <p className="text-slate-400 text-sm mt-1">Hệ thống phân ca matrix tối ưu theo Server & Khung giờ</p>
          </div>

          {/* Navigation Tabs */}
          <div className="flex bg-slate-900 border border-slate-800 p-1.5 rounded-xl self-start md:self-center">
            <button
              onClick={() => setActiveTab('matrix')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-all ${activeTab === 'matrix'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                : 'text-slate-400 hover:text-slate-200'
                }`}
            >
              <Calendar className="w-4 h-4" />Quản lý Phân ca
            </button>
            <button
              onClick={() => setActiveTab('shifts')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-all ${activeTab === 'shifts'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                : 'text-slate-400 hover:text-slate-200'
                }`}
            >
              <Clock className="w-4 h-4" /> Quản lý Ca làm
            </button>
            <button
              onClick={() => setActiveTab('servers')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-all ${activeTab === 'servers'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                : 'text-slate-400 hover:text-slate-200'
                }`}
            >
              <ServerIcon className="w-4 h-4" /> Quản lý Server
            </button>
          </div>
        </div>

        {/* Global Week Toolbar (Visible for matrix and shifts tabs) */}
        {activeTab !== 'servers' && (
          <div className="space-y-4">
            {isWeekLocked && (
              <div className="flex items-start gap-3 bg-amber-500/10 border border-amber-500/20 text-amber-400 p-4 rounded-xl text-sm leading-relaxed font-sans">
                <ShieldAlert className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="font-semibold block mb-0.5">⚠️ Chú ý: Tuần này đã chốt bảng lương!</strong>
                  Các thao tác như thêm ca làm, phân công nhân sự, sửa/xóa ca trực, sao chép lịch từ tuần khác sẽ bị vô hiệu hóa để bảo vệ tính nhất quán dữ liệu lương. Vui lòng mở khóa bảng lương trong trang Payroll nếu bạn muốn điều chỉnh.
                </div>
              </div>
            )}
            <div className="relative z-40 flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-900/50 border border-slate-800/80 p-4 rounded-xl backdrop-blur-xl">
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-slate-400">Tuần phân ca:</span>
              <DatePicker
                selected={selectedDate}
                startDate={selectedDate}
                endDate={weekEndDate}
                onChange={async (date: Date | null) => {
                  if (date) {
                    const boundary = await fetchWeekBoundary(date);
                    if (boundary) {
                      setWeekBoundary(boundary);
                      setSelectedDate(parseISO(boundary.start_date));
                    } else {
                      setSelectedDate(startOfWeek(date, { weekStartsOn: 1 }));
                    }
                  }
                }}
                value={`Tuần: ${format(selectedDate, 'dd/MM')} - ${format(weekEndDate, 'dd/MM')}`}
                formatWeekDay={formatWeekDayLabel}
                portalId="shift-week-datepicker-portal"
                popperClassName="shift-week-datepicker-popper"
                popperPlacement="bottom-start"
                className="flex h-10 w-52 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-cyan-400 font-semibold focus:outline-none focus:ring-1 focus:ring-cyan-500 cursor-pointer"
              />
            </div>

            <div className="text-xs text-slate-500 font-mono">
              {getDayShortName(weekDays[0])} ({format(weekDays[0], 'dd/MM')}) - {getDayShortName(weekDays[weekDays.length - 1])} ({format(weekDays[weekDays.length - 1], 'dd/MM')}) ({weekBoundary?.start_time || '07:00'} → {weekBoundary?.end_time || '06:59'} • {totalDaysCount} ngày)
            </div>
          </div>
          </div>
        )}

        {/* TAB 1: MATRIX VIEW */}
        {activeTab === 'matrix' && (
          <div className="space-y-6">

            {/* Matrix Table */}
            <Card className={`transition-all duration-200 overflow-hidden shadow-2xl relative ${
              isFullscreen
                ? 'fixed inset-0 z-50 w-screen h-screen bg-slate-950 border-none p-0 flex flex-col rounded-none'
                : 'bg-slate-900/40 border border-slate-800 rounded-xl'
            }`}>
              {isFullscreen && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsFullscreen(false)}
                  className="absolute top-4 right-4 h-8 w-8 z-50 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border border-slate-800 dark:border-slate-200 hover:bg-slate-800 dark:hover:bg-slate-200 shadow-lg rounded-full flex items-center justify-center transition-all"
                  title="Thoát toàn màn hình (Esc)"
                >
                  <X className="w-5 h-5" />
                </Button>
              )}

              {!isFullscreen && (
                <CardHeader className="pb-3 border-b border-slate-800/60 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="min-w-0 w-full md:flex-1 overflow-hidden">
                    <CardTitle className="text-base sm:text-lg font-bold text-slate-200 flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-cyan-400 shrink-0" /> Bảng Phân Phối Ca Tuần
                    </CardTitle>
                    <CardDescription className="text-xs sm:text-sm truncate mt-0.5">
                      Click vào từng ô giao nhau giữa Server/Ca và Ngày để phân ca cho nhân viên.
                    </CardDescription>
                  </div>
                  
                  {/* Filters & Actions */}
                  <div className="flex items-center gap-2 z-40 w-full md:w-auto">
                    {/* Desktop Filters & Actions (md and up) */}
                    <div className="hidden md:flex flex-wrap items-center gap-3">
                      {/* Server Select Filter */}
                      <div className="w-48 text-slate-900">
                        <Select
                          instanceId="matrix-server-filter"
                          placeholder="Lọc theo Server"
                          options={[
                            { value: 'all', label: '⚡ Tất cả Server' },
                            ...servers.map((s: any) => ({ value: String(s.id), label: `Server ${s.name}` }))
                          ]}
                          styles={selectStyles}
                          value={[
                            { value: 'all', label: '⚡ Tất cả Server' },
                            ...servers.map((s: any) => ({ value: String(s.id), label: `Server ${s.name}` }))
                          ].find(o => o.value === selectedServerFilter)}
                          onChange={(opt: any) => setSelectedServerFilter(opt ? opt.value : 'all')}
                          menuPortalTarget={menuPortalTarget}
                        />
                      </div>

                      {/* Staff Select Filter */}
                      <div className="w-52 text-slate-900">
                        <Select
                          instanceId="matrix-user-filter"
                          placeholder="Lọc theo Nhân viên"
                          options={[
                            { value: 'all', label: '👤 Tất cả Nhân viên' },
                            ...users.map((u: any) => ({ value: String(u.id), label: u.full_name }))
                          ]}
                          styles={selectStyles}
                          value={[
                            { value: 'all', label: '👤 Tất cả Nhân viên' },
                            ...users.map((u: any) => ({ value: String(u.id), label: u.full_name }))
                          ].find(o => o.value === selectedUserFilter)}
                          onChange={(opt: any) => setSelectedUserFilter(opt ? opt.value : 'all')}
                          menuPortalTarget={menuPortalTarget}
                        />
                      </div>

                      {/* Clear Filters Button */}
                      {(selectedServerFilter !== 'all' || selectedUserFilter !== 'all') && (
                        <Button
                          variant="ghost"
                          onClick={() => {
                            setSelectedServerFilter('all');
                            setSelectedUserFilter('all');
                          }}
                          className="h-10 px-3 text-red-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg flex items-center gap-1.5 transition-all text-xs font-semibold shrink-0"
                        >
                          <X className="w-4 h-4" />
                          Xóa lọc
                        </Button>
                      )}

                      {/* Import Excel Button */}
                      <Button
                        disabled={isWeekLocked}
                        onClick={() => {
                          document.getElementById('excel-import-input')?.click();
                        }}
                        className="bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold h-10 px-3.5 rounded-lg flex items-center gap-1.5 transition-all text-xs active:scale-[0.98] disabled:opacity-55 disabled:cursor-not-allowed"
                      >
                        <Plus className="w-4 h-4" />
                        Nhập Excel
                      </Button>

                      {/* Fullscreen Toggle Button */}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setIsFullscreen(!isFullscreen)}
                        className="h-10 w-10 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg flex items-center justify-center transition-all shrink-0"
                        title={isFullscreen ? "Thu nhỏ" : "Toàn màn hình"}
                      >
                        {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
                      </Button>
                    </div>

                    {/* Mobile Compact Single-Row Bar (below md) */}
                    <div className="flex md:hidden items-center gap-2 w-full">
                      <Button
                        variant="outline"
                        onClick={() => setIsMobileFilterOpen(true)}
                        className={`h-9 px-3 rounded-lg flex items-center gap-1.5 border text-xs font-semibold transition-all relative shrink-0 ${
                          selectedServerFilter !== 'all' || selectedUserFilter !== 'all'
                            ? 'bg-cyan-50 dark:bg-cyan-950/20 border-cyan-300 dark:border-cyan-800 text-cyan-600 dark:text-cyan-400'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-cyan-400 hover:bg-slate-900'
                        }`}
                      >
                        <Filter className="w-3.5 h-3.5" />
                        Lọc lịch
                        {(selectedServerFilter !== 'all' || selectedUserFilter !== 'all') && (
                          <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-cyan-500 text-white dark:text-slate-950 text-[9px] font-bold rounded-full flex items-center justify-center shadow border border-white dark:border-slate-950">
                            !
                          </span>
                        )}
                      </Button>

                      {(selectedServerFilter !== 'all' || selectedUserFilter !== 'all') && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            setSelectedServerFilter('all');
                            setSelectedUserFilter('all');
                          }}
                          className="h-9 w-9 text-red-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg flex items-center justify-center shrink-0"
                          title="Xóa lọc nhanh"
                        >
                          <XCircle className="w-4 h-4" />
                        </Button>
                      )}

                      <Button
                        disabled={isWeekLocked}
                        onClick={() => {
                          document.getElementById('excel-import-input')?.click();
                        }}
                        className="flex-1 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold h-9 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all text-xs active:scale-[0.98] disabled:opacity-55 disabled:cursor-not-allowed"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Nhập Excel
                      </Button>

                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setIsFullscreen(!isFullscreen)}
                        className="h-9 w-9 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg flex items-center justify-center transition-all shrink-0"
                        title={isFullscreen ? "Thu nhỏ" : "Toàn màn hình"}
                      >
                        {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                      </Button>
                    </div>

                    <input
                      id="excel-import-input"
                      type="file"
                      accept=".xlsx, .xls"
                      className="hidden"
                      onChange={handleExcelImport}
                    />
                  </div>
                </CardHeader>
              )}
              <CardContent className="p-0 flex-1 min-h-0 flex flex-col">
                {shifts.length === 0 ? (
                  <div className="text-center py-12 text-slate-500 space-y-3">
                    <ShieldAlert className="w-10 h-10 mx-auto text-slate-700" />
                    <p className="text-sm">Chưa có khung giờ/ca làm nào được tạo. Hãy sang tab **Quản lý Ca làm**.</p>
                  </div>
                ) : (
                  <div className={isFullscreen
                    ? "flex-1 min-h-0 flex flex-col [&_[data-slot=table-container]]:flex-1 [&_[data-slot=table-container]]:min-h-0 [&_[data-slot=table-container]]:overflow-auto [&_[data-slot=table-container]]:max-h-full"
                    : "[&_[data-slot=table-container]]:max-h-[70vh] [&_[data-slot=table-container]]:overflow-auto"
                  }>
                    {filteredShifts.length === 0 ? (
                      <div className="text-center py-16 text-slate-500 space-y-3 bg-white dark:bg-slate-950">
                        <Users className="w-10 h-10 mx-auto text-slate-700" />
                        <p className="text-sm font-mono">Không có ca làm nào khớp với bộ lọc hiện tại.</p>
                      </div>
                    ) : (
                      <Table>
                        <TableHeader className="bg-slate-100 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800">
                          <TableRow className="hover:bg-transparent border-slate-200 dark:border-slate-800">
                            <TableHead className="sticky left-0 top-0 z-30 w-[132px] max-w-[132px] sm:w-56 sm:max-w-none px-2 sm:px-4 text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-bold border-r border-slate-200 dark:border-slate-800/80 bg-slate-100 dark:bg-slate-950 transform-gpu">SERVER / CA</TableHead>
                            {weekDays.map((day, index) => {
                              const isToday = format(new Date(), 'yyyy-MM-dd') === format(day, 'yyyy-MM-dd');
                              return (
                                <TableHead key={index} className={`sticky top-0 z-20 text-center font-bold min-w-[100px] sm:min-w-[120px] text-xs sm:text-sm transition-colors ${isToday ? 'bg-cyan-50 dark:bg-cyan-950 text-cyan-600 dark:text-cyan-300' : 'bg-slate-100 dark:bg-slate-950 text-slate-700 dark:text-slate-300'} transform-gpu`}>
                                  <div>{format(day, 'EEEE', { locale: vi }).replace('Thứ', 'T')}</div>
                                  <div className="text-xs font-mono mt-0.5 opacity-80">{format(day, 'dd/MM')}</div>
                                </TableHead>
                              );
                            })}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredShifts.map((shift: any) => (
                            <TableRow key={shift.id} className="group border-slate-800/60 hover:bg-slate-900/30 transition-colors">
                              <TableCell
                                onContextMenu={(e) => {
                                  if (isWeekLocked) return;
                                  e.preventDefault();
                                  setContextMenu({
                                    x: e.clientX,
                                    y: e.clientY,
                                    shift,
                                  });
                                }}
                                className="sticky left-0 z-10 w-[132px] max-w-[132px] sm:w-56 sm:max-w-none font-medium border-r border-slate-200 dark:border-slate-800/80 py-2 px-2 sm:py-3 sm:px-4 bg-white dark:bg-slate-950 group-hover:bg-white dark:group-hover:bg-[#0f172a] transition-colors transform-gpu group/cell-header"
                              >
                                <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-2 w-full">
                                  <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 min-w-0 w-full sm:w-auto">
                                    <span className="text-xs sm:text-sm font-semibold text-cyan-600 dark:text-cyan-400 tracking-tight truncate max-w-full">
                                      {shift.server?.name || 'N/A'}
                                    </span>
                                    {shift.name && (
                                      <span className="text-[11px] sm:text-xs font-normal text-slate-500 dark:text-slate-400 truncate max-w-full">
                                        ({shift.name})
                                      </span>
                                    )}
                                  </div>
                                  
                                  {/* Action buttons shown on hover (desktop), otherwise show start_time */}
                                  <div className="relative flex items-center shrink-0">
                                    {/* Time Badge (hidden on desktop hover) */}
                                    <span className="sm:group-hover/cell-header:opacity-0 transition-opacity duration-150 text-[11px] sm:text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/60 px-1.5 py-0.5 rounded font-mono flex items-center gap-1">
                                      <Clock className="w-3 h-3 text-cyan-500" />
                                      {shift.start_time}
                                    </span>
                                    
                                    {/* Edit/Delete Buttons (shown on desktop hover) */}
                                    {!isWeekLocked && (
                                      <div className="hidden sm:flex absolute inset-y-0 right-0 items-center gap-1 opacity-0 pointer-events-none group-hover/cell-header:opacity-100 group-hover/cell-header:pointer-events-auto transition-opacity duration-150 bg-white dark:bg-[#0f172a] pl-2">
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleEditShiftClick(shift);
                                          }}
                                          className="h-6 w-6 p-0 bg-slate-950 border-slate-800 text-slate-300 hover:text-cyan-400 hover:bg-slate-900 rounded active:scale-95"
                                          title="Sửa ca"
                                        >
                                          <Edit2 className="w-3 h-3" />
                                        </Button>
                                        <Button
                                          variant="destructive"
                                          size="sm"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleDeleteShift(shift.id);
                                          }}
                                          className="h-6 w-6 p-0 rounded active:scale-95"
                                          title="Xóa ca"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </Button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </TableCell>

                                                            {/* Cells (8 days: Mon → next Mon) */}
                              {weekDays.map((day, idx) => {
                                const targetDate = getDatabaseWorkDate(shift, day);
                                const dateStr = format(targetDate, 'yyyy-MM-dd');
                                const isCellInCurrentWeek = isShiftInCurrentWeek(shift, day);
                                
                                // Find assignments for this specific shift on this specific date
                                const cellAssigns = assignments.filter(
                                  (a: any) => a.shift_id === shift.id && format(new Date(a.work_date), 'yyyy-MM-dd') === dateStr
                                );

                                const isDragSelected = dragStartCell && 
                                  dragStartCell.shift.id === shift.id && 
                                  idx >= Math.min(dragStartCell.idx, dragCurrentIdx ?? dragStartCell.idx) && 
                                  idx <= Math.max(dragStartCell.idx, dragCurrentIdx ?? dragStartCell.idx);

                                return (
                                  <TableCell
                                    key={idx}
                                    onClick={() => {
                                      if (isWeekLocked) return;
                                      if (!isCellInCurrentWeek) return;
                                      handleCellClick(shift, day);
                                    }}
                                    onMouseEnter={() => {
                                      if (dragStartCell && dragStartCell.shift.id === shift.id) {
                                        setDragCurrentIdx(idx);
                                      }
                                    }}
                                    className={`text-center p-2 border-r border-slate-800/30 relative group/cell min-h-[60px] transition-all ${
                                      isWeekLocked 
                                        ? 'cursor-not-allowed bg-slate-900/5 dark:bg-slate-950/10' 
                                        : !isCellInCurrentWeek
                                        ? 'cursor-not-allowed bg-slate-900/30 dark:bg-slate-950/30 opacity-50'
                                        : 'cursor-pointer hover:bg-cyan-500/5'
                                    } ${isDragSelected ? 'ring-2 ring-cyan-500 bg-cyan-500/10 dark:bg-cyan-500/10 z-10' : ''}`}
                                  >
                                    {!isCellInCurrentWeek ? (
                                      <span className="text-xs text-slate-600 font-semibold select-none">—</span>
                                    ) : cellAssigns.length === 0 ? (
                                      <span className="text-xs text-red-500/40 font-semibold select-none group-hover/cell:text-cyan-400">x</span>
                                    ) : (
                                      <div className="flex flex-col gap-1 items-center justify-center">
                                        {cellAssigns.map((a: any) => (
                                          <Badge
                                            key={a.id}
                                            variant="outline"
                                            className="bg-cyan-50 dark:bg-cyan-950/30 border-cyan-200 dark:border-cyan-800/60 text-cyan-800 dark:text-cyan-300 text-[11px] px-2 py-0.5 max-w-[140px] truncate"
                                          >
                                            {a.user?.full_name}
                                          </Badge>
                                        ))}
                                      </div>
                                    )}
                                    {/* Quick edit overlay indicator */}
                                    {!isWeekLocked && isCellInCurrentWeek && (
                                      <div className="absolute right-1 top-1 opacity-0 group-hover/cell:opacity-100 transition-opacity">
                                        <Edit2 className="w-3 h-3 text-cyan-400" />
                                      </div>
                                    )}
                                    {/* Fill handle in the bottom-right corner */}
                                    {!isWeekLocked && isCellInCurrentWeek && (
                                      <div
                                        className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-cyan-500 hover:bg-cyan-400 border border-slate-950 cursor-crosshair z-30 opacity-0 group-hover/cell:opacity-100 transition-opacity"
                                        onMouseDown={(e) => {
                                          e.stopPropagation();
                                          e.preventDefault();
                                          const assignedUserIds = cellAssigns.map((a: any) => a.user_id);
                                          setDragStartCell({
                                            shift,
                                            dateStr,
                                            idx,
                                            userIds: assignedUserIds
                                          });
                                          setDragCurrentIdx(idx);
                                        }}
                                        title="Kéo để sao chép cho các ngày khác (Fill Handle)"
                                      />
                                    )}
                                  </TableCell>
                                );
                              })}
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Weekly Summary Report */}
            <Card className="bg-slate-900/40 border-slate-800 backdrop-blur-xl">
              <CardHeader className="pb-3 border-b border-slate-800/60">
                <CardTitle className="text-lg font-bold text-slate-200 flex items-center gap-2">
                  <Users className="w-5 h-5 text-cyan-400" /> Thống Kê Giờ Làm Trong Tuần
                </CardTitle>
                <CardDescription>Tổng hợp số ca trực và thời gian làm việc (giờ quy đổi) của từng nhân sự từ Thứ 2 đến Chủ Nhật.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-slate-100 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800">
                      <TableRow className="hover:bg-transparent border-slate-200 dark:border-slate-800">
                        <TableHead className="text-slate-700 dark:text-slate-300 font-bold">NHÂN VIÊN</TableHead>
                        <TableHead className="text-right text-slate-700 dark:text-slate-300 font-bold pr-6">TỔNG SỐ CA TRỰC</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {getWeeklySummary().map((row: any, idx) => (
                        <TableRow key={idx} className="border-slate-800 hover:bg-slate-800/20">
                          <TableCell className="font-semibold text-slate-200">{row.name}</TableCell>
                          <TableCell className="text-right font-mono text-cyan-400 font-bold pr-6">{row.shiftCount} ca</TableCell>
                        </TableRow>
                      ))}
                      {getWeeklySummary().length === 0 && (
                        <TableRow>
                          <TableCell colSpan={2} className="text-center py-6 text-slate-500">
                            Chưa có dữ liệu thống kê tuần.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 2: SHIFT MANAGEMENT */}
        {activeTab === 'shifts' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

            {/* Create Shift Form */}
            <Card className="bg-slate-900 border-slate-800 text-slate-100 lg:col-span-1 shadow-xl">
              <CardHeader>
                <CardTitle className="text-lg font-bold flex items-center gap-2">
                  <Plus className="w-5 h-5 text-cyan-400" /> Thêm Khung Giờ Mới
                </CardTitle>
                <CardDescription>Tạo ca làm gắn liền với một Server cụ thể.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400 font-medium font-mono">CHỌN SERVER (*)</label>
                  <Select
                    isMulti
                    instanceId="form-server-select"
                    options={serverOptions}
                    styles={selectStyles}
                    placeholder="-- Chọn Server game (Có thể chọn nhiều) --"
                    value={serverOptions.filter((o: any) => newShift.server_ids.includes(o.value))}
                    onChange={(selectedOptions: any) => {
                      const ids = selectedOptions ? selectedOptions.map((o: any) => o.value) : [];
                      setNewShift({ ...newShift, server_ids: ids });
                    }}
                    menuPortalTarget={menuPortalTarget}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400 font-medium font-mono">TÊN MÔ TẢ (TÙY CHỌN)</label>
                  <Input
                    className="bg-slate-950 border-slate-800 text-white rounded-lg focus-visible:ring-cyan-500/20 focus-visible:border-cyan-500 font-mono"
                    placeholder="VD: Đêm chẵn, Ngày lẻ..."
                    value={newShift.name}
                    onChange={e => setNewShift({ ...newShift, name: e.target.value })}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && newShift.server_ids.length > 0 && newShift.start_time) {
                        handleCreateShift();
                      }
                    }}
                  />
                </div>

                <div className="space-y-1.5 flex flex-col">
                  <label className="text-xs text-slate-400 font-medium font-mono">CHỌN TUẦN CHO CA LÀM (*)</label>
                  <DatePicker
                    selected={newShift.week_start_date}
                    startDate={newShift.week_start_date || undefined}
                    endDate={newShiftWeekEnd || (newShift.week_start_date ? addDays(newShift.week_start_date, totalDaysCount) : undefined)}
                    onChange={async (date: Date | null) => {
                      if (date) {
                        const boundary = await fetchWeekBoundary(date);
                        if (boundary) {
                          setNewShift({ ...newShift, week_start_date: parseISO(boundary.start_date) });
                          setNewShiftWeekEnd(parseISO(boundary.end_date));
                        } else {
                          const monday = startOfWeek(date, { weekStartsOn: 1 });
                          setNewShift({ ...newShift, week_start_date: monday });
                          setNewShiftWeekEnd(addDays(monday, 7));
                        }
                      }
                    }}
                    value={newShift.week_start_date ? `Tuần: ${format(newShift.week_start_date, 'dd/MM')} - ${format(newShiftWeekEnd || addDays(newShift.week_start_date, totalDaysCount), 'dd/MM')}` : ''}
                    formatWeekDay={formatWeekDayLabel}
                    popperClassName="z-50"
                    className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-cyan-500 cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5 flex flex-col">
                  <label className="text-xs text-slate-400 font-medium font-mono">GIỜ BẮT ĐẦU CA (*)</label>
                  <DatePicker
                    selected={newShift.start_time}
                    onChange={(date: Date | null) => setNewShift({ ...newShift, start_time: date })}
                    showTimeSelect
                    showTimeSelectOnly
                    timeIntervals={15}
                    timeCaption="Giờ"
                    dateFormat="HH:mm"
                    timeFormat="HH:mm"
                    popperClassName="z-50"
                    className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-cyan-500 cursor-pointer"
                  />
                </div>

                {isWeekLocked && (
                  <p className="text-xs text-amber-500 font-mono text-center mb-2">Tuần được chọn đã chốt bảng lương. Không thể thêm ca.</p>
                )}
                <Button
                  onClick={handleCreateShift}
                  disabled={isWeekLocked || newShift.server_ids.length === 0 || !newShift.start_time || !newShift.week_start_date}
                  className="bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-bold w-full h-10 rounded-lg transition-all active:scale-[0.98] disabled:opacity-55 disabled:cursor-not-allowed"
                >
                  Thêm Khung Giờ
                </Button>
              </CardContent>
            </Card>

            {/* Shift List Table */}
            <Card className="bg-slate-900 border-slate-800 text-slate-100 lg:col-span-2 shadow-xl">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <div>
                  <CardTitle className="text-lg font-bold">Danh sách Ca Làm (Khung giờ)</CardTitle>
                  <CardDescription>Danh sách các khung giờ hoạt động được cấu hình theo từng Server.</CardDescription>
                </div>
                {false && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setHistoryDrawerType('SHIFT_MANAGEMENT')}
                    className="border-slate-700 bg-slate-900/60 hover:bg-cyan-500/10 hover:border-cyan-500/50 text-cyan-400 font-medium h-9 px-3 rounded-lg flex items-center gap-1.5 transition-all text-xs shrink-0 cursor-pointer"
                    title="Xem lịch sử cấu hình ca làm"
                  >
                    <History className="w-4 h-4" />
                    Lịch sử ca
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-0">
                {shifts.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-10 font-mono">Chưa có ca làm nào được cấu hình.</p>
                ) : (
                  <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
                    <Table>
                      <TableHeader className="bg-slate-100 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800">
                        <TableRow className="hover:bg-transparent border-slate-200 dark:border-slate-800">
                          <TableHead className="text-slate-700 dark:text-slate-300 font-bold w-16">STT</TableHead>
                          <TableHead className="text-slate-700 dark:text-slate-300 font-bold">Server</TableHead>
                          <TableHead className="text-slate-700 dark:text-slate-300 font-bold">Mô tả ca</TableHead>
                          <TableHead className="text-slate-700 dark:text-slate-300 font-bold">Thời gian</TableHead>
                          <TableHead className="text-slate-700 dark:text-slate-300 font-bold text-right pr-6">Thao tác</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {shifts.map((s: any, index: number) => (
                          <TableRow key={s.id} className="border-slate-800/60 hover:bg-slate-800/30 transition-colors">
                            <TableCell className="font-mono text-xs text-slate-500 font-semibold">{index + 1}</TableCell>
                            <TableCell className="font-semibold text-cyan-600 dark:text-cyan-400">{s.server?.name || 'N/A'}</TableCell>
                            <TableCell className="text-slate-300 font-medium">{s.name || '—'}</TableCell>
                            <TableCell className="font-mono text-xs text-slate-400 flex items-center gap-1 mt-3">
                              <Clock className="w-3.5 h-3.5 text-slate-500" />
                              {s.start_time}
                            </TableCell>
                            <TableCell className="text-right pr-6">
                              <div className="flex justify-end gap-1.5">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={isWeekLocked}
                                  onClick={() => handleEditShiftClick(s)}
                                  className="h-8 px-2.5 bg-slate-950 border-slate-800 text-slate-300 hover:text-cyan-400 hover:bg-slate-900 rounded-lg active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  variant="destructive"
                                  size="sm"
                                  disabled={isWeekLocked}
                                  onClick={() => handleDeleteShift(s.id)}
                                  className="h-8 px-2.5 rounded-lg active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 3: SERVER MANAGEMENT */}
        {activeTab === 'servers' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

            {/* Create Server Form */}
            <Card className="bg-slate-900 border-slate-800 text-slate-100 lg:col-span-1 shadow-xl">
              <CardHeader>
                <CardTitle className="text-lg font-bold flex items-center gap-2">
                  <Plus className="w-5 h-5 text-cyan-400" /> Thêm Server Mới
                </CardTitle>
                <CardDescription>Tạo các server game tương ứng với bảng phân ca.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400 font-medium font-mono">TÊN SERVER (CHỈ NHẬP SỐ) (*)</label>
                  <Input
                    className="bg-slate-950 border-slate-800 text-white rounded-lg focus-visible:ring-cyan-500/20 focus-visible:border-cyan-500 font-mono"
                    placeholder="VD: 2293, 2334..."
                    value={newServerName}
                    onChange={e => {
                      const val = e.target.value.replace(/\D/g, '');
                      setNewServerName(val);
                    }}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && newServerName.trim()) {
                        handleCreateServer();
                      }
                    }}
                  />
                </div>
                <Button
                  onClick={handleCreateServer}
                  disabled={!newServerName.trim()}
                  className="bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-bold w-full h-10 rounded-lg transition-all active:scale-[0.98]"
                >
                  Tạo Server
                </Button>
              </CardContent>
            </Card>

            {/* Server List Table */}
            <Card className="bg-slate-900 border-slate-800 text-slate-100 lg:col-span-2 shadow-xl">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <div>
                  <CardTitle className="text-lg font-bold">Danh sách Server hoạt động</CardTitle>
                  <CardDescription>Quản lý danh sách các server game có thể phân phối ca làm.</CardDescription>
                </div>
                {false && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setHistoryDrawerType('SERVERS')}
                    className="border-slate-700 bg-slate-900/60 hover:bg-cyan-500/10 hover:border-cyan-500/50 text-cyan-400 font-medium h-9 px-3 rounded-lg flex items-center gap-1.5 transition-all text-xs shrink-0 cursor-pointer"
                    title="Xem lịch sử cấu hình server"
                  >
                    <History className="w-4 h-4" />
                    Lịch sử server
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-0">
                {servers.filter((s: any) => !s.name.includes('+')).length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-10 font-mono">Chưa có server nào được tạo.</p>
                ) : (
                  <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
                    <Table>
                      <TableHeader className="bg-slate-100 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800">
                        <TableRow className="hover:bg-transparent border-slate-200 dark:border-slate-800">
                          <TableHead className="text-slate-700 dark:text-slate-300 font-bold w-16">STT</TableHead>
                          <TableHead className="text-slate-700 dark:text-slate-300 font-bold">Tên Server</TableHead>
                          <TableHead className="text-slate-700 dark:text-slate-300 font-bold">Trạng thái</TableHead>
                          <TableHead className="text-slate-700 dark:text-slate-300 font-bold text-right pr-6">Thao tác</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {servers
                          .filter((s: any) => !s.name.includes('+'))
                          .map((s: any, index: number) => (
                            <TableRow key={s.id} className="border-slate-800/60 hover:bg-slate-800/30 transition-colors">
                              <TableCell className="font-mono text-xs text-slate-500 font-semibold">{index + 1}</TableCell>
                              <TableCell className="font-semibold text-cyan-600 dark:text-cyan-400 font-mono text-sm">{s.name}</TableCell>
                              <TableCell>
                                <Badge
                                  variant="outline"
                                  className={
                                    s.status === 'ACTIVE'
                                      ? 'bg-green-500/10 border-green-500/30 text-green-400 text-xs'
                                      : 'bg-slate-800 border-slate-700 text-slate-500 text-xs'
                                  }
                                >
                                  {s.status === 'ACTIVE' ? 'Đang hoạt động' : 'Tạm dừng'}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right pr-6">
                                <Button
                                  variant="destructive"
                                  size="sm"
                                  onClick={() => handleDeleteServer(s.id)}
                                  className="h-8 px-2.5 rounded-lg active:scale-95"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* DIALOG: MULTI-USER ASSIGN CELL MODAL */}
        <Dialog open={isAssignDialogOpen} onOpenChange={setIsAssignDialogOpen}>
          <DialogContent className="bg-slate-900 text-white border-slate-800 rounded-xl sm:max-w-[460px]">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold flex items-center gap-2">
                <Users className="w-5.5 h-5.5 text-cyan-400" /> Cập Nhật Phân Ca Làm
              </DialogTitle>
              <DialogDescription className="text-slate-600 dark:text-slate-400 text-sm mt-1">
                Phân bổ nhân viên tham gia ca trực cho Server{" "}
                <strong className="font-bold text-cyan-600 dark:text-cyan-400">
                  {activeCell?.shift?.server?.name}
                </strong>{" "}
                vào ngày{" "}
                <strong className="font-bold text-slate-900 dark:text-slate-200">
                  {activeCell ? format(parseISO(activeCell.dateStr), 'dd/MM/yyyy') : ''}
                </strong>{" "}
                lúc{" "}
                <strong className="font-bold text-slate-900 dark:text-slate-200">
                  {activeCell?.shift?.start_time}
                </strong>.
              </DialogDescription>
              {activeCell?.shift?.start_time && (
                <div className="mt-4 p-3 bg-slate-100 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 rounded-xl text-xs space-y-1.5 text-slate-650 dark:text-slate-400">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-300">
                    <Bell className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                    <span>Thời gian gửi thông báo dự kiến:</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pl-5 font-mono text-[11px]">
                    <div>
                      <span className="text-slate-500 dark:text-slate-500 block uppercase text-[9px] tracking-wider mb-0.5">Nhắc nhân sự</span>
                      <span className="text-cyan-600 dark:text-cyan-400 font-bold text-xs">
                        {getNotificationTime(activeCell.shift.start_time, (systemSettings?.reminderMinutes ?? 10) + (systemSettings?.preparationMinutes ?? 0))}
                      </span>{' '}
                      <span className="text-[10px] text-slate-500 dark:text-slate-500">(T-{(systemSettings?.reminderMinutes ?? 10) + (systemSettings?.preparationMinutes ?? 0)}m)</span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-500 block uppercase text-[9px] tracking-wider mb-0.5">Báo quản lý</span>
                      <span className="text-amber-600 dark:text-amber-400 font-bold text-xs">
                        {getNotificationTime(activeCell.shift.start_time, (systemSettings?.unconfirmedWarningMinutes ?? 5) + (systemSettings?.preparationMinutes ?? 0))}
                      </span>{' '}
                      <span className="text-[10px] text-slate-500 dark:text-slate-500">(T-{(systemSettings?.unconfirmedWarningMinutes ?? 5) + (systemSettings?.preparationMinutes ?? 0)}m)</span>
                    </div>
                  </div>
                </div>
              )}
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <label className="text-xs text-slate-400 font-bold font-mono">CHỌN NHÂN VIÊN TRỰC CA (Mutil-select)</label>
                {activeCell && (
                  <Select
                    isMulti
                    instanceId="matrix-user-select"
                    options={staffOptions}
                    styles={selectStyles}
                    placeholder="-- Chọn một hoặc nhiều nhân sự --"
                    value={staffOptions.filter((o: any) => activeCell.userIds.includes(o.value))}
                    onChange={(selectedOptions: any) => {
                      const ids = selectedOptions ? selectedOptions.map((o: any) => o.value) : [];
                      setActiveCell({ ...activeCell, userIds: ids });
                    }}
                    menuPortalTarget={menuPortalTarget}
                  />
                )}
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setIsAssignDialogOpen(false);
                  setActiveCell(null);
                }}
                className="border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg h-10 px-4"
              >
                Hủy bỏ
              </Button>
              <Button
                onClick={handleSaveCellAssignments}
                className="bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-bold rounded-lg h-10 px-4 transition-all active:scale-[0.98]"
              >
                Cập nhật ca trực
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* DIALOG: INITIALIZE WEEK MODAL */}
        <Dialog 
          open={isInitWeekDialogOpen} 
          onOpenChange={(open) => {
            if (!open) {
              const startStr = dialogWeekStr || format(selectedDate, 'yyyy-MM-dd');
              dismissWeek(startStr);
              setDialogWeekStr(null);
            }
            setIsInitWeekDialogOpen(open);
          }}
        >
          <DialogContent className="bg-slate-900 text-white border-slate-800 rounded-xl sm:max-w-[460px]">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold flex items-center gap-2">
                <Calendar className="w-5.5 h-5.5 text-cyan-400" /> Khởi Tạo Tuần Mới
              </DialogTitle>
              <DialogDescription className="text-slate-600 dark:text-slate-400 text-sm mt-1">
                Tuần từ <strong className="text-slate-200">{dialogWeekStr ? format(parseISO(dialogWeekStr), 'dd/MM/yyyy') : ''}</strong> đến <strong className="text-slate-200">{format(weekEndDate, 'dd/MM/yyyy')}</strong> chưa được khởi tạo ca làm việc nào.
              </DialogDescription>
            </DialogHeader>

            <div className="py-4 text-sm text-slate-350 space-y-4 leading-relaxed">
              <p className="text-slate-400">
                Vui lòng chọn phương thức thiết lập lịch làm việc cho tuần này:
              </p>
              
              <div className="space-y-3.5 bg-slate-950/40 p-4 border border-slate-800/60 rounded-xl">
                <div className="flex gap-2.5 items-start">
                  <div className="w-5 h-5 rounded-full bg-cyan-500/10 text-cyan-400 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">1</div>
                  <div>
                    <strong className="text-slate-100 font-semibold block text-sm">Kế thừa ca trực từ tuần trước:</strong>
                    <span className="text-xs text-slate-400">Tự động sao chép toàn bộ danh sách ca làm (khung giờ + server) của tuần trước sang tuần này (các ô gán nhân sự sẽ để trống).</span>
                  </div>
                </div>
                
                <div className="flex gap-2.5 items-start border-t border-slate-800/60 pt-3.5">
                  <div className="w-5 h-5 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">2</div>
                  <div>
                    <strong className="text-slate-100 font-semibold block text-sm">Bắt đầu tuần mới trống:</strong>
                    <span className="text-xs text-slate-400">Tạo một tuần trống hoàn toàn để bạn tự thiết lập và thêm các khung giờ thủ công từ đầu.</span>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="gap-2 sm:justify-between flex flex-col sm:flex-row">
              <Button
                variant="outline"
                onClick={handleCloseInitDialog}
                className="border-slate-800 text-slate-300 hover:bg-slate-850 hover:text-white rounded-lg h-10 px-4"
              >
                Bắt đầu tuần mới trống
              </Button>
              <Button
                onClick={handleCloneWeek}
                className="bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-bold rounded-lg h-10 px-4 transition-all active:scale-[0.98]"
              >
                Kế thừa ca trực từ tuần trước
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* DIALOG: EDIT SHIFT MODAL */}
        <Dialog open={isEditShiftDialogOpen} onOpenChange={setIsEditShiftDialogOpen}>
          <DialogContent className="bg-slate-900 text-white border-slate-800 rounded-xl sm:max-w-[460px]">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold flex items-center gap-2">
                <Edit2 className="w-5.5 h-5.5 text-cyan-400" /> Chỉnh Sửa Ca Làm Việc
              </DialogTitle>
              <DialogDescription className="text-slate-600 dark:text-slate-400 text-sm mt-1">
                Cập nhật thông tin ca làm của Server <strong className="text-cyan-400">{editingShift?.server?.name}</strong>.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-sm">
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400 font-medium font-mono">CHỌN SERVER (*)</label>
                <Select
                  isMulti
                  instanceId="edit-server-select"
                  options={serverOptions}
                  styles={selectStyles}
                  placeholder="-- Chọn Server game (Có thể chọn nhiều) --"
                  value={serverOptions.filter((o: any) => editShiftData.server_ids.includes(o.value))}
                  onChange={(selectedOptions: any) => {
                    const ids = selectedOptions ? selectedOptions.map((o: any) => o.value) : [];
                    setEditShiftData({ ...editShiftData, server_ids: ids });
                  }}
                  menuPortalTarget={menuPortalTarget}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-slate-400 font-medium font-mono">TÊN MÔ TẢ (TÙY CHỌN)</label>
                <Input
                  className="bg-slate-950 border-slate-800 text-white rounded-lg focus-visible:ring-cyan-500/20 focus-visible:border-cyan-500 font-mono"
                  placeholder="VD: Đêm chẵn, Ngày lẻ..."
                  value={editShiftData.name}
                  onChange={e => setEditShiftData({ ...editShiftData, name: e.target.value })}
                />
              </div>

              <div className="space-y-1.5 flex flex-col">
                <label className="text-xs text-slate-400 font-medium font-mono">GIỜ BẮT ĐẦU CA (*)</label>
                <DatePicker
                  selected={editShiftData.start_time}
                  onChange={(date: Date | null) => setEditShiftData({ ...editShiftData, start_time: date })}
                  showTimeSelect
                  showTimeSelectOnly
                  timeIntervals={15}
                  timeCaption="Giờ"
                  dateFormat="HH:mm"
                  timeFormat="HH:mm"
                  popperClassName="z-[9999]"
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-cyan-500 cursor-pointer"
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setIsEditShiftDialogOpen(false);
                  setEditingShift(null);
                }}
                className="border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg h-10 px-4"
              >
                Hủy bỏ
              </Button>
              <Button
                onClick={handleSaveShiftEdit}
                disabled={!editShiftData.start_time || editShiftData.server_ids.length === 0}
                className="bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-bold rounded-lg h-10 px-4 transition-all active:scale-[0.98]"
              >
                Lưu thay đổi
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* DIALOG: EXCEL USER MAPPING MODAL */}
        <Dialog open={isMappingDialogOpen} onOpenChange={setIsMappingDialogOpen}>
          <DialogContent className="bg-slate-900 text-white border-slate-800 rounded-xl sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold flex items-center gap-2">
                <Users className="w-5.5 h-5.5 text-cyan-400" /> Khớp Tên Nhân Viên Excel
              </DialogTitle>
              <DialogDescription className="text-slate-400 text-xs mt-1">
                Phát hiện nhân sự trong file Excel chưa khớp với cơ sở dữ liệu. Vui lòng thiết lập liên kết dưới đây:
              </DialogDescription>
            </DialogHeader>

            <div className="max-h-[350px] overflow-y-auto space-y-4 py-4 pr-1 text-sm">
              {excelUnmappedNames.length === 0 ? (
                <div className="text-center py-8 text-emerald-450 bg-slate-950/40 border border-emerald-500/20 rounded-xl space-y-2">
                  <p className="text-emerald-400 font-bold text-base">🎉 Hoàn tất đối khớp nhân sự!</p>
                  <p className="text-xs text-slate-400">Tất cả nhân sự trong file Excel đã được liên kết hoặc tự động tạo tài khoản.</p>
                </div>
              ) : (
                excelUnmappedNames.map((excelName) => (
                  <div key={excelName} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-950/40 p-3 rounded-lg border border-slate-800/80">
                    <span className="font-mono text-cyan-400 font-bold shrink-0">{excelName}</span>
                    
                    <div className="w-full sm:w-64 text-slate-900">
                      <Select
                        instanceId={`map-select-${excelName}`}
                        placeholder="-- Chọn nông dân hoặc Bỏ qua --"
                        options={[
                          { value: 'skip', label: '🚫 Bỏ qua (Không phân công)' },
                          ...users
                            .filter((u: any) => u.role !== 'ADMIN')
                            .map((u: any) => ({ value: u.id, label: u.full_name }))
                        ]}
                        styles={selectStyles}
                        value={
                          excelUserMap[excelName]
                            ? { 
                                value: excelUserMap[excelName], 
                                label: users.find(u => u.id === excelUserMap[excelName])?.full_name || 'Đã liên kết' 
                              }
                            : { value: 'skip', label: '🚫 Bỏ qua (Không phân công)' }
                        }
                        onChange={(opt: any) => {
                          const val = opt ? opt.value : 'skip';
                          setExcelUserMap(prev => {
                            const updated = { ...prev };
                            if (val === 'skip') {
                              delete updated[excelName];
                            } else {
                              updated[excelName] = val;
                            }
                            return updated;
                          });
                        }}
                        menuPortalTarget={menuPortalTarget}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>

            <DialogFooter className="gap-2 flex-col sm:flex-row sm:justify-between items-stretch sm:items-center">
              <div className="flex gap-2 flex-col sm:flex-row">
                <Button
                  variant="outline"
                  onClick={() => {
                    setIsMappingDialogOpen(false);
                    setExcelParsedData(null);
                    setExcelUserMap({});
                    setExcelUnmappedNames([]);
                  }}
                  className="border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg h-10 px-4"
                >
                  Hủy bỏ
                </Button>
                {excelUnmappedNames.length > 0 && (
                  <Button
                    disabled={isCreatingUsers}
                    onClick={handleAutoCreateUsers}
                    className="bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-500/35 text-emerald-400 font-bold rounded-lg h-10 px-4 transition-all active:scale-[0.98]"
                  >
                    {isCreatingUsers ? 'Đang tạo...' : 'Tự động tạo nhân sự'}
                  </Button>
                )}
              </div>
              <Button
                disabled={isImporting || isCreatingUsers}
                onClick={() => {
                  if (excelParsedData) {
                    submitExcelImport(excelParsedData.week_start_date, excelParsedData.rawAssignments, excelUserMap, excelParsedData.fileName);
                  }
                }}
                className="bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-bold rounded-lg h-10 px-4 transition-all active:scale-[0.98] flex items-center gap-1.5 self-end sm:self-auto"
              >
                {isImporting ? 'Đang xử lý...' : 'Xác nhận & Nhập lịch'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Custom Context Menu */}
        {contextMenu && (
          <div
            className="fixed bg-slate-900 border border-slate-800 text-slate-100 rounded-lg shadow-xl py-1 w-36 z-[9999]"
            style={{ top: contextMenu.y, left: contextMenu.x }}
          >
            <button
              onClick={() => {
                handleEditShiftClick(contextMenu.shift);
                setContextMenu(null);
              }}
              className="w-full text-left px-3 py-2 text-xs font-semibold hover:bg-slate-850 flex items-center gap-2 text-slate-200 hover:text-cyan-400"
            >
              <Edit2 className="w-3.5 h-3.5" /> Chỉnh sửa ca
            </button>
            <button
              onClick={() => {
                handleDeleteShift(contextMenu.shift.id);
                setContextMenu(null);
              }}
              className="w-full text-left px-3 py-2 text-xs font-semibold hover:bg-red-500/10 text-red-400 hover:text-red-300 flex items-center gap-2"
            >
              <Trash2 className="w-3.5 h-3.5" /> Xóa ca làm
            </button>
          </div>
        )}

        {/* Fullscreen Preloader / Loading Overlay */}
        {isImporting && (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex flex-col items-center justify-center z-[99999] transition-all">
            <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl flex flex-col items-center gap-4 shadow-2xl max-w-sm text-center">
              <div className="w-12 h-12 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin" />
              <div className="space-y-1">
                <p className="text-lg font-bold text-slate-100">Đang nhập dữ liệu...</p>
                <p className="text-sm text-slate-400">Hệ thống đang kiểm tra cấu trúc file và xử lý phân ca. Vui lòng không tắt hoặc thao tác trên màn hình.</p>
              </div>
            </div>
          </div>
        )}

        {/* Page History Drawer with smooth slide-in/out transitions */}
        <PageHistoryDrawer
          isOpen={false}
          onClose={() => setHistoryDrawerType(null)}
          page={activeHistoryPage}
          title={
            activeHistoryPage === 'SHIFTS'
              ? 'Lịch Sử Phân Ca & Upload Excel'
              : activeHistoryPage === 'SHIFT_MANAGEMENT'
              ? 'Lịch Sử Quản Lý Ca Làm'
              : 'Lịch Sử Quản Lý Server'
          }
        />

        {/* DIALOG: MOBILE FILTERS MODAL */}
        <Dialog open={isMobileFilterOpen} onOpenChange={setIsMobileFilterOpen}>
          <DialogContent className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-800 rounded-xl sm:max-w-[400px]">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                <SlidersHorizontal className="w-5 h-5 text-cyan-600 dark:text-cyan-400" /> Bộ Lọc Lịch Làm
              </DialogTitle>
              <DialogDescription className="text-slate-500 dark:text-slate-400 text-sm mt-1">
                Chọn server hoặc nhân viên để lọc bảng phân ca.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-3 text-sm">
              <div className="space-y-1.5">
                <label className="text-slate-500 dark:text-slate-400 font-medium block">Lọc theo Server:</label>
                <div className="text-slate-900">
                  <Select
                    instanceId="matrix-server-filter-mobile"
                    placeholder="Lọc theo Server"
                    options={[
                      { value: 'all', label: '⚡ Tất cả Server' },
                      ...servers.map((s: any) => ({ value: String(s.id), label: `Server ${s.name}` }))
                    ]}
                    styles={selectStyles}
                    value={[
                      { value: 'all', label: '⚡ Tất cả Server' },
                      ...servers.map((s: any) => ({ value: String(s.id), label: `Server ${s.name}` }))
                    ].find(o => o.value === selectedServerFilter)}
                    onChange={(opt: any) => setSelectedServerFilter(opt ? opt.value : 'all')}
                    menuPortalTarget={menuPortalTarget}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-500 dark:text-slate-400 font-medium block">Lọc theo Nhân viên:</label>
                <div className="text-slate-900">
                  <Select
                    instanceId="matrix-user-filter-mobile"
                    placeholder="Lọc theo Nhân viên"
                    options={[
                      { value: 'all', label: '👤 Tất cả Nhân viên' },
                      ...users.map((u: any) => ({ value: String(u.id), label: u.full_name }))
                    ]}
                    styles={selectStyles}
                    value={[
                      { value: 'all', label: '👤 Tất cả Nhân viên' },
                      ...users.map((u: any) => ({ value: String(u.id), label: u.full_name }))
                    ].find(o => o.value === selectedUserFilter)}
                    onChange={(opt: any) => setSelectedUserFilter(opt ? opt.value : 'all')}
                    menuPortalTarget={menuPortalTarget}
                  />
                </div>
              </div>
            </div>

            <DialogFooter className="flex flex-col gap-2 mt-2">
              {(selectedServerFilter !== 'all' || selectedUserFilter !== 'all') && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSelectedServerFilter('all');
                    setSelectedUserFilter('all');
                  }}
                  className="border-red-200 dark:border-red-900/30 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 font-semibold rounded-lg h-10 px-4 w-full"
                >
                  Xóa bộ lọc
                </Button>
              )}
              <Button
                onClick={() => setIsMobileFilterOpen(false)}
                className="bg-cyan-500 hover:bg-cyan-600 text-white dark:text-slate-950 font-bold rounded-lg h-10 px-4 w-full"
              >
                Áp dụng
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

      </div>
    </div>
  );
}
