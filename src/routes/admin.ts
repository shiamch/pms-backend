import express from 'express'
import { adminBlogRouter } from '../modules/blogs/blog.routes'
import {
    adminCourseRouter,
    adminLessonRouter,
    adminSectionRouter,
    adminTrashRouter,
} from '../modules/courses/course.routes'
import {
    expenseCategoryRouter,
    productRouter,
} from '../modules/expenses/catalog/catalog.routes'
import { expenseRouter } from '../modules/expenses/expenses/expense.routes'
import { recurringRouter } from '../modules/expenses/recurring/recurring.routes'
import { budgetRouter } from '../modules/expenses/budgets/budget.routes'
import { reportRouter } from '../modules/expenses/reports/report.routes'

/**
 * Every admin feature is mounted here. The whole group is protected by
 * `authenticate` in app.ts, so routes here do not add it again.
 */
const adminRouter = express.Router()

adminRouter.use('/blogs', adminBlogRouter)
adminRouter.use('/courses', adminCourseRouter)
adminRouter.use('/course-sections', adminSectionRouter)
adminRouter.use('/lessons', adminLessonRouter)
adminRouter.use('/trash', adminTrashRouter)
adminRouter.use('/expense-categories', expenseCategoryRouter)
adminRouter.use('/products', productRouter)
adminRouter.use('/expenses', expenseRouter)
adminRouter.use('/recurring-expenses', recurringRouter)
adminRouter.use('/budgets', budgetRouter)
adminRouter.use('/expense-reports', reportRouter)

export default adminRouter
