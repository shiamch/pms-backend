import 'reflect-metadata'
import path from 'path'
import { types } from 'pg'
import { DataSource } from 'typeorm'
import { Config } from '.'
import { User } from '../modules/users/user.entity'
import { RefreshToken } from '../modules/auth/refresh-token.entity'
import { Blog } from '../modules/blogs/blog.entity'
import { ExpenseCategory } from '../modules/expenses/catalog/expense-category.entity'
import { Product } from '../modules/expenses/catalog/product.entity'
import { Expense } from '../modules/expenses/expenses/expense.entity'
import { ExpenseItem } from '../modules/expenses/expenses/expense-item.entity'
import { RecurringExpense } from '../modules/expenses/recurring/recurring-expense.entity'
import { RecurringOccurrence } from '../modules/expenses/recurring/recurring-occurrence.entity'
import { Budget } from '../modules/expenses/budgets/budget.entity'
import { Course } from '../modules/courses/course.entity'
import { CourseSection } from '../modules/courses/course-section.entity'
import { Lesson } from '../modules/courses/lesson.entity'
import { Student } from '../modules/students/student.entity'
import { StudentIdentity } from '../modules/students/student-identity.entity'
import { StudentSession } from '../modules/students/student-session.entity'
import { StudentEmailCode } from '../modules/students/password/student-email-code.entity'
import { LessonCompletion } from '../modules/students/lesson-completion.entity'

// Return DATE columns as plain 'YYYY-MM-DD' strings. By default `pg` turns
// them into a JS Date at local midnight, which shifts the day when it is
// serialized as UTC (raw queries would report 21 Nov as 20 Nov 18:00Z).
const PG_DATE_OID = 1082
types.setTypeParser(PG_DATE_OID, (value) => value)

export const AppDataSource = new DataSource({
    type: 'postgres',
    host: Config.DB_HOST,
    port: Config.DB_PORT,
    username: Config.DB_USERNAME,
    password: Config.DB_PASSWORD,
    database: Config.DB_NAME,
    // Never use synchronize outside tests, it can drop production data.
    synchronize: false,
    logging: false,
    entities: [
        User,
        RefreshToken,
        Blog,
        ExpenseCategory,
        Product,
        Expense,
        ExpenseItem,
        RecurringExpense,
        RecurringOccurrence,
        Budget,
        Course,
        CourseSection,
        Lesson,
        Student,
        StudentIdentity,
        StudentSession,
        StudentEmailCode,
        LessonCompletion,
    ],
    migrations: [path.join(__dirname, '../migration/*.{ts,js}')],
    subscribers: [],
})
