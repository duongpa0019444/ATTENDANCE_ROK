import { Controller, Get, Post, Put, Delete, Param, Body, Query, UseGuards, Request, BadRequestException } from '@nestjs/common';
import { PayrollService } from './payroll.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Permissions } from '../auth/permissions.decorator';
import { Role } from '@prisma/client';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.MANAGER)
@Permissions('can_edit_payroll')
@Controller('payroll')
export class PayrollController {
  constructor(private readonly payrollService: PayrollService) {}

  @Get()
  async getPayroll(
    @Query('start_date') startDate: string,
    @Query('end_date') endDate: string,
  ) {
    if (!startDate || !endDate) {
      throw new Error('Missing start_date or end_date');
    }
    return this.payrollService.calculatePayroll(startDate, endDate);
  }

  @Get('my-payroll')
  @Roles(Role.ADMIN, Role.MANAGER, Role.STAFF)
  async getMyPayroll(
    @Request() req: any,
    @Query('start_date') startDate: string,
    @Query('end_date') endDate: string,
  ) {
    if (!startDate || !endDate) {
      throw new Error('Missing start_date or end_date');
    }
    const result = await this.payrollService.calculatePayroll(startDate, endDate, req.user.userId);
    return result[0] || null;
  }

  @Get('settings')
  async getSettings() {
    return this.payrollService.getSettings();
  }

  @Post('settings')
  async updateSettings(
    @Request() req: any,
    @Body()
    body: {
      nightShift22_24Bonus?: number;
      nightShift0_3Bonus?: number;
      nightShift3_7Bonus?: number;
      weekendBonus?: number;
      defaultServerSalary?: number;
    },
  ) {
    return this.payrollService.updateSettings(body, req.user?.userId);
  }

  @Get('allowances')
  async getAllowances(
    @Query('start_date') startDate?: string,
    @Query('end_date') endDate?: string,
  ) {
    return this.payrollService.getAllowances(startDate, endDate);
  }

  @Post('allowances')
  async createAllowance(
    @Request() req: any,
    @Body()
    body: {
      work_date: string;
      amount: number;
      note?: string;
    },
  ) {
    return this.payrollService.upsertAllowance(body, req.user?.userId);
  }

  @Put('allowances/:id')
  async updateAllowance(
    @Request() req: any,
    @Param('id') id: string,
    @Body()
    body: {
      work_date: string;
      amount: number;
      note?: string;
    },
  ) {
    return this.payrollService.updateAllowance(id, body, req.user?.userId);
  }

  @Delete('allowances/:id')
  async deleteAllowance(@Request() req: any, @Param('id') id: string) {
    return this.payrollService.deleteAllowance(id, req.user?.userId);
  }

  @Get('lock-status')
  @Permissions('can_edit_payroll', 'can_edit_shifts')
  async getLockStatus(
    @Query('start_date') startDate: string,
    @Query('end_date') endDate: string,
  ) {
    if (!startDate || !endDate) {
      throw new Error('Missing start_date or end_date');
    }
    return this.payrollService.getPeriodLockStatus(startDate, endDate);
  }

  @Post('lock')
  async lockPeriod(
    @Request() req: any,
    @Body()
    body: {
      start_date: string;
      end_date: string;
    },
  ) {
    if (!body.start_date || !body.end_date) {
      throw new Error('Missing start_date or end_date');
    }
    return this.payrollService.lockPeriod(body.start_date, body.end_date, req.user?.userId);
  }

  @Post('unlock')
  async unlockPeriod(
    @Request() req: any,
    @Body()
    body: {
      start_date: string;
      end_date: string;
    },
  ) {
    if (!body.start_date || !body.end_date) {
      throw new Error('Missing start_date or end_date');
    }
    return this.payrollService.unlockPeriod(body.start_date, body.end_date, req.user?.userId);
  }

  @Post('adjustments')
  async upsertAdjustment(
    @Request() req: any,
    @Body()
    body: {
      userId: string;
      startDate: string;
      endDate: string;
      adjustmentPercent?: number;
      fundPercent?: number;
      adjustmentAmount?: number;
      otherAllowance?: number;
      note?: string;
    },
  ) {
    if (!body.userId || !body.startDate || !body.endDate) {
      throw new Error('Missing userId, startDate or endDate');
    }
    return this.payrollService.upsertAdjustment(body, req.user?.userId);
  }

  @Get('weekly-fund')
  async getWeeklyFund(@Query('start_date') startDate: string) {
    if (!startDate) {
      throw new Error('Missing start_date');
    }
    return this.payrollService.getWeeklyFund(startDate);
  }

  @Post('weekly-fund')
  async upsertWeeklyFund(
    @Request() req: any,
    @Body()
    body: {
      start_date: string;
      end_date: string;
      amount: number;
    },
  ) {
    if (!body.start_date || !body.end_date) {
      throw new Error('Missing start_date or end_date');
    }
    return this.payrollService.upsertWeeklyFund(body, req.user?.userId);
  }
  @Post('custom-base-salary')
  async setCustomBaseSalary(
    @Request() req: any,
    @Body()
    body: {
      userId: string;
      startDate: string;
      customBaseSalary: number | null;
    },
  ) {
    if (!body.userId || !body.startDate) {
      throw new BadRequestException('Missing userId or startDate');
    }
    return this.payrollService.setCustomBaseSalary(body, req.user?.userId);
  }

}
