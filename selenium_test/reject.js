
const { Builder, By, until } = require('selenium-webdriver');
const assert = require('assert');

// =====================================
// CONFIGURATION
// =====================================

const WAIT_TIME = 10000;
const PAUSE_TIME = 1000;

const FA_EMAIL = 'kavitha.h.s@kletech.ac.in';
const FA_PASSWORD = 'Abcd@12345';

const HOD_EMAIL = 'vijayalakshmi.m@kletech.ac.in';
const HOD_PASSWORD = 'Abcd@12345';

const FA_REASON =
    'Insufficient supporting documents for the submitted activity.';

const HOD_REASON =
    'Activity details do not satisfy the approval requirements.';

let passed = 0;
let failed = 0;

// =====================================
// COMMON HELPERS
// =====================================

const pause = async (driver) => {
    await driver.sleep(PAUSE_TIME);
};

// =====================================
// LOGIN
// =====================================

async function login(driver, email, password, role) {

    console.log(`\nLogging in as ${role}...`);

    await driver.wait(
        until.elementLocated(By.id('login-id')),
        WAIT_TIME
    );

    const emailField = await driver.findElement(
        By.id('login-id')
    );

    const passwordField = await driver.findElement(
        By.id('login-pw')
    );

    await emailField.clear();
    await emailField.sendKeys(email);

    await passwordField.clear();
    await passwordField.sendKeys(password);

    const captchaField = await driver.wait(
        until.elementLocated(By.id('login-cap')),
        WAIT_TIME
    );

    await driver.wait(
        until.elementIsVisible(captchaField),
        WAIT_TIME
    );

    await driver.wait(
        until.elementIsEnabled(captchaField),
        WAIT_TIME
    );

    await captchaField.click();

    console.log(`Enter CAPTCHA manually for ${role}.`);

    await driver.wait(async () => {

        const value = await captchaField.getAttribute('value');

        return value && value.trim().length === 5;

    }, 120000, 'CAPTCHA was not entered.');

    const loginButton = await driver.findElement(
        By.css('.login-submit')
    );

    await loginButton.click();

    // Wait until login page disappears.
    await driver.wait(async () => {

        const fields = await driver.findElements(
            By.id('login-id')
        );

        return fields.length === 0;

    }, WAIT_TIME, 'Login did not complete.');

    await pause(driver);

    console.log(`${role} login successful.`);
}

// =====================================
// LOGOUT
// =====================================

async function logout(driver) {

    console.log('\nLogging out...');

    const logoutButton = await driver.wait(
        until.elementLocated(
            By.xpath(
                "//button[contains(translate(normalize-space(.),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'logout') or contains(translate(normalize-space(.),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'log out') or contains(translate(normalize-space(.),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'sign out')]"
            )
        ),
        WAIT_TIME
    );

    await driver.wait(
        until.elementIsVisible(logoutButton),
        WAIT_TIME
    );

    await logoutButton.click();

    await driver.wait(
        until.elementLocated(By.id('login-id')),
        WAIT_TIME
    );

    await pause(driver);

    console.log('Logout successful.');
}

// =====================================
// OPEN APPEALS PAGE
// =====================================

async function openAppealsPage(driver) {

    console.log('\nOpening Appeals page...');

    const reviewButton = await driver.wait(
        until.elementLocated(
            By.xpath(
                "//*[self::button or self::a or @role='button'][contains(normalize-space(.),'Review All')]"
            )
        ),
        WAIT_TIME,
        'Review All button was not found.'
    );

    await driver.wait(
        until.elementIsVisible(reviewButton),
        WAIT_TIME
    );

    await reviewButton.click();

    // Wait for the appeals table.
    await driver.wait(
        until.elementLocated(
            By.css('.tbl tbody tr')
        ),
        WAIT_TIME,
        'Appeals table did not load.'
    );

    await pause(driver);

    console.log('Appeals page opened successfully.');
}

// =====================================
// SELECT ALL STATUS
// =====================================

async function selectAllStatus(driver) {

    console.log('\nSelecting All status...');

    const dropdown = await driver.wait(
        until.elementLocated(
            By.css('.filter-bar select')
        ),
        WAIT_TIME
    );

    const options = await dropdown.findElements(
        By.css('option')
    );

    let found = false;

    for (const option of options) {

        const text = (await option.getText())
            .trim()
            .toLowerCase();

        const value = (
            await option.getAttribute('value') || ''
        ).toLowerCase();

        if (text === 'all' || value === 'all') {

            await option.click();
            found = true;
            break;
        }
    }

    assert(found, 'All status option was not found.');

    await pause(driver);

    console.log('All appeals displayed.');
}

// =====================================
// FIND TOPMOST ELIGIBLE APPEAL
// =====================================

async function findTopmostAppeal(driver, expectedStatus) {

    console.log(
        `\nFinding topmost appeal: ${expectedStatus}`
    );

    await driver.wait(
        async () => {
            const rows = await driver.findElements(
                By.css('.tbl tbody tr')
            );

            return rows.length > 0;
        },
        WAIT_TIME,
        'No appeal rows were loaded.'
    );

    const rows = await driver.findElements(
        By.css('.tbl tbody tr')
    );

    for (const row of rows) {

        try {

            const text = await row.getText();

            if (!text.includes(expectedStatus)) {
                continue;
            }

            const buttons = await row.findElements(
                By.xpath(
                    ".//button[normalize-space()='Reject']"
                )
            );

            for (const button of buttons) {

                if (
                    await button.isDisplayed() &&
                    await button.isEnabled()
                ) {

                    console.log('Eligible appeal found:');
                    console.log(text);

                    return row;
                }
            }

        } catch (error) {
            continue;
        }
    }

    throw new Error(
        `No eligible appeal found with status: ${expectedStatus}`
    );
}

// =====================================
// SAVE APPEAL DETAILS
// =====================================

async function saveAppealIdentity(row) {

    const lines = (await row.getText())
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean);

    return {
        studentName: lines[0],
        studentId: lines[1],
        activityCode: lines[2],
        activityTitle: lines[3]
    };
}

// =====================================
// FIND EXACT APPEAL
// =====================================

async function findExactAppeal(driver, appeal) {

    const rows = await driver.findElements(
        By.css('.tbl tbody tr')
    );

    for (const row of rows) {

        try {

            const text = await row.getText();

            if (
                text.includes(appeal.studentName) &&
                text.includes(appeal.studentId) &&
                text.includes(appeal.activityCode) &&
                text.includes(appeal.activityTitle)
            ) {
                return row;
            }

        } catch (error) {
            continue;
        }
    }

    throw new Error(
        'Selected appeal could not be found.'
    );
}

// =====================================
// FIND REJECT BUTTON
// =====================================

async function findRejectButton(row) {

    const buttons = await row.findElements(
        By.xpath(
            ".//button[normalize-space()='Reject']"
        )
    );

    for (const button of buttons) {

        if (
            await button.isDisplayed() &&
            await button.isEnabled()
        ) {
            return button;
        }
    }

    return null;
}

// =====================================
// REJECT APPEAL
// =====================================

async function rejectAppeal(driver, appeal, reason, role) {

    console.log(`\n${role}: REJECTING APPEAL`);

    const row = await findExactAppeal(
        driver,
        appeal
    );

    console.log(await row.getText());

    const rejectButton = await findRejectButton(row);

    assert(
        rejectButton,
        'Reject button is not available.'
    );

    await rejectButton.click();

    await pause(driver);

    // Enter rejection reason.
    const reasonField = await driver.wait(
        until.elementLocated(
            By.css(
                '.modal-overlay textarea, .modal textarea, [role="dialog"] textarea'
            )
        ),
        WAIT_TIME
    );

    await driver.wait(
        until.elementIsVisible(reasonField),
        WAIT_TIME
    );

    await reasonField.sendKeys(reason);

    console.log('Rejection reason entered.');

    // Confirm rejection.
    const confirmButton = await driver.wait(
        until.elementLocated(
            By.xpath(
                "//*[contains(@class,'modal-overlay') or contains(@class,'modal') or @role='dialog']//button[normalize-space()='Confirm Reject']"
            )
        ),
        WAIT_TIME
    );

    await driver.wait(
        until.elementIsVisible(confirmButton),
        WAIT_TIME
    );

    await driver.wait(
        until.elementIsEnabled(confirmButton),
        WAIT_TIME
    );

    await confirmButton.click();

    console.log('Confirm Reject clicked.');

    // Wait for confirmation modal to close.
    await driver.wait(async () => {

        const modals = await driver.findElements(
            By.css('.modal-overlay')
        );

        for (const modal of modals) {

            try {

                if (await modal.isDisplayed()) {
                    return false;
                }

            } catch (error) {
                continue;
            }
        }

        return true;

    }, WAIT_TIME, 'Rejection modal did not close.');

    await pause(driver);

    passed++;

    console.log(`${role} rejection confirmation completed.`);
}

// =====================================
// FA REJECTION TEST
// =====================================

async function runFATest(driver) {

    console.log(
        '\n========== FACULTY ADVISOR TEST =========='
    );

    // FA Login
    await login(
        driver,
        FA_EMAIL,
        FA_PASSWORD,
        'FA'
    );

    // Open FA Appeals
    await openAppealsPage(driver);

    // Show all appeals
    await selectAllStatus(driver);

    // Find topmost FA pending appeal
    const topRow = await findTopmostAppeal(
        driver,
        'With Faculty Advisor'
    );

    const appeal = await saveAppealIdentity(topRow);

    console.log('\nFA TOPMOST APPEAL:');
    console.log(appeal);

    // Reject FA appeal
    await rejectAppeal(
        driver,
        appeal,
        FA_REASON,
        'FA'
    );

    // FA Logout
    await logout(driver);

    console.log('\nFA TEST COMPLETED.');
}

// =====================================
// HOD REJECTION TEST
// =====================================

async function runHODTest(driver) {

    console.log(
        '\n========== HOD REJECTION TEST =========='
    );

    // HOD Login
    await login(
        driver,
        HOD_EMAIL,
        HOD_PASSWORD,
        'HOD'
    );

    // Open HOD Appeals
    await openAppealsPage(driver);

    // Show all appeals
    await selectAllStatus(driver);

    // Find topmost HOD pending appeal
    const topRow = await findTopmostAppeal(
        driver,
        'With HOD'
    );

    const appeal = await saveAppealIdentity(topRow);

    console.log('\nHOD TOPMOST APPEAL:');
    console.log(appeal);

    // Reject HOD appeal
    await rejectAppeal(
        driver,
        appeal,
        HOD_REASON,
        'HOD'
    );

    console.log('\nHOD TEST COMPLETED.');
}

// =====================================
// MAIN TEST
// =====================================

async function runRejectionTest() {

    let driver;

    try {

        driver = await new Builder()
            .forBrowser('chrome')
            .build();

        console.log('\nSTARTING REJECTION TEST');

        await driver.get(
            'http://localhost:5173'
        );

        // FA rejection
        await runFATest(driver);

        // HOD rejection
        await runHODTest(driver);

        console.log('\n================================');
        console.log('REJECTION TEST COMPLETED');
        console.log('Passed:', passed);
        console.log('Failed:', failed);
        console.log('================================');

    } catch (error) {

        failed++;

        console.error(
            '\nTEST ERROR:',
            error
        );

        console.log('\n================================');
        console.log('REJECTION TEST SUMMARY');
        console.log('Passed:', passed);
        console.log('Failed:', failed);
        console.log('================================');

    } finally {

        if (driver) {

            await driver.sleep(2000);

            await driver.quit().catch(() => {});

            console.log('Chrome closed.');
        }
    }
}

runRejectionTest();
