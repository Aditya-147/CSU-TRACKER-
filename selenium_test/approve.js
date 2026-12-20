
const { Builder, By, until } = require('selenium-webdriver');
const assert = require('assert');

// ==========================================
// CONFIGURATION
// ==========================================

const APP_URL = 'http://localhost:5173';

const FA_ID = 'kavitha.h.s@kletech.ac.in';
const FA_PASSWORD = 'Abcd@12345';

const HOD_ID = 'vijayalakshmi.m@kletech.ac.in';
const HOD_PASSWORD = 'Abcd@12345';

const WAIT_TIME = 15000;

let passed = 0;
let failed = 0;

// Stores the exact appeal selected by FA.
let targetAppeal = null;

const pause = async (driver) => driver.sleep(2000);


// ==========================================
// CLOSE OPEN MODALS
// ==========================================

async function closeOpenModal(driver) {

    console.log('Checking for open modals...');

    for (let attempt = 0; attempt < 5; attempt++) {

        const overlays = await driver.findElements(
            By.css('.modal-overlay')
        );

        let modalFound = false;

        for (const overlay of overlays) {

            try {

                if (!(await overlay.isDisplayed())) continue;

                modalFound = true;

                const buttons = await overlay.findElements(
                    By.css('button')
                );

                let clicked = false;

                for (const button of buttons) {

                    try {

                        if (
                            await button.isDisplayed() &&
                            await button.isEnabled()
                        ) {
                            await button.click();
                            clicked = true;
                            break;
                        }

                    } catch (error) {
                        continue;
                    }
                }

                if (!clicked) {
                    throw new Error(
                        'Unable to close open modal.'
                    );
                }

                await driver.wait(async () => {

                    const current = await driver.findElements(
                        By.css('.modal-overlay')
                    );

                    for (const modal of current) {
                        try {
                            if (await modal.isDisplayed()) {
                                return false;
                            }
                        } catch (error) {
                            continue;
                        }
                    }

                    return true;

                }, WAIT_TIME);

                await pause(driver);
                break;

            } catch (error) {

                if (error.name === 'StaleElementReferenceError') {
                    continue;
                }

                throw error;
            }
        }

        if (!modalFound) break;
    }

    console.log('Modal check completed.');
}


// ==========================================
// LOGIN
// ==========================================

async function login(driver, userId, password, role) {

    console.log(`\nLogging in as ${role}...`);

    await driver.get(APP_URL);
    await pause(driver);

    await closeOpenModal(driver);

    await driver.wait(
        until.elementLocated(By.id('login-id')),
        WAIT_TIME
    );

    await driver.findElement(By.id('login-id'))
        .sendKeys(userId);

    await driver.findElement(By.id('login-pw'))
        .sendKeys(password);

    console.log('Enter CAPTCHA manually in Chrome.');

    const captcha = await driver.wait(
        until.elementLocated(By.id('login-cap')),
        WAIT_TIME
    );

    await driver.wait(
        until.elementIsVisible(captcha),
        WAIT_TIME
    );

    // Wait for manual CAPTCHA entry.
    await driver.wait(async () => {

        try {
            const value = await captcha.getAttribute('value');
            return value && value.trim().length === 5;
        } catch {
            return false;
        }

    }, 120000);

    await pause(driver);

    await driver.findElement(
        By.css('.login-submit')
    ).click();

    await pause(driver);

    console.log(`${role} login completed.`);
}


// ==========================================
// LOGOUT
// ==========================================

async function logout(driver, role) {

    console.log(`\nLogging out from ${role}...`);

    await closeOpenModal(driver);

    const logoutButton = await driver.wait(
        until.elementLocated(
            By.xpath(
                "//button[contains(translate(normalize-space(.), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'logout') or contains(translate(normalize-space(.), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'log out') or contains(translate(normalize-space(.), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'sign out')] | //a[contains(translate(normalize-space(.), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'logout') or contains(translate(normalize-space(.), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'log out') or contains(translate(normalize-space(.), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'sign out')]"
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

    console.log(`${role} logout completed.`);
}


// ==========================================
// OPEN APPEALS PAGE
// ==========================================

async function openAppealsPage(driver, role) {

    const headingText =
        role === 'fa'
            ? 'Appeal Verification'
            : 'Credit Approvals';

    const reviewButton = await driver.wait(
        until.elementLocated(
            By.xpath(
                "//button[contains(., 'Review All')] | //a[contains(., 'Review All')]"
            )
        ),
        WAIT_TIME
    );

    await driver.wait(
        until.elementIsVisible(reviewButton),
        WAIT_TIME
    );

    await reviewButton.click();

    await driver.wait(
        until.elementLocated(
            By.xpath(
                `//*[contains(normalize-space(), '${headingText}')]`
            )
        ),
        WAIT_TIME
    );

    await pause(driver);

    console.log(`${role.toUpperCase()}: Appeals page opened.`);
}


// ==========================================
// SELECT ALL STATUS
// ==========================================

async function selectAllStatus(driver) {

    const dropdown = await driver.wait(
        until.elementLocated(
            By.css('.filter-bar select')
        ),
        WAIT_TIME
    );

    await dropdown.click();

    const options = await dropdown.findElements(
        By.css('option')
    );

    let found = false;

    for (const option of options) {

        const value = await option.getAttribute('value');
        const text = (await option.getText()).trim().toLowerCase();

        if (value === 'all' || text === 'all') {

            await option.click();
            found = true;
            break;
        }
    }

    if (!found) {
        throw new Error('All status option not found.');
    }

    await pause(driver);

    console.log('Status filter set to All.');
}


// ==========================================
// FIND TOPMOST APPEAL
// ==========================================

async function findAppealRow(driver) {

    const rows = await driver.findElements(
        By.css('.tbl tbody tr')
    );

    for (const row of rows) {

        const text = (await row.getText()).trim();

        if (
            text &&
            !text.toLowerCase().includes('no records') &&
            !text.toLowerCase().includes('no appeals')
        ) {
            return row;
        }
    }

    throw new Error('No appeal found in the table.');
}


// ==========================================
// SAVE APPEAL IDENTITY
// ==========================================

async function saveAppealIdentity(driver) {

    const row = await findAppealRow(driver);

    const text = await row.getText();

    const lines = text
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean);

    if (lines.length < 4) {
        throw new Error('Unable to identify the topmost appeal.');
    }

    targetAppeal = {
        studentName: lines[0],
        studentId: lines[1],
        activityCode: lines[2],
        activityTitle: lines[3]
    };

    console.log('\nTOPMOST APPEAL SELECTED:');
    console.log(targetAppeal);

    return row;
}


// ==========================================
// FIND THE SAME APPEAL FOR HOD
// ==========================================

async function findSameAppeal(driver) {

    if (!targetAppeal) {
        throw new Error('No appeal identity saved from FA.');
    }

    const rows = await driver.findElements(
        By.css('.tbl tbody tr')
    );

    for (const row of rows) {

        const text = await row.getText();

        if (
            text.includes(targetAppeal.studentName) &&
            text.includes(targetAppeal.studentId) &&
            text.includes(targetAppeal.activityCode) &&
            text.includes(targetAppeal.activityTitle)
        ) {
            return row;
        }
    }

    throw new Error(
        'The exact appeal approved by FA was not found for HOD.'
    );
}


// ==========================================
// FIND APPROVE BUTTON
// ==========================================

async function findApproveButton(row) {

    const buttons = await row.findElements(
        By.css('button')
    );

    for (const button of buttons) {

        const text = (await button.getText())
            .trim()
            .toLowerCase();

        if (
            text === 'approve' &&
            await button.isEnabled()
        ) {
            return button;
        }
    }

    return null;
}


// ==========================================
// VERIFY STATUS
// ==========================================

async function verifyStatus(driver, expectedStatus) {

    await driver.wait(async () => {

        try {

            const row = await findSameAppeal(driver);
            const text = await row.getText();

            return text.includes(expectedStatus);

        } catch {
            return false;
        }

    }, WAIT_TIME);

    console.log(`Verified status: ${expectedStatus}`);
}


// ==========================================
// APPROVE APPEAL
// ==========================================

async function approveAppeal(
    driver,
    role,
    expectedStatus
) {

    const row = await findSameAppeal(driver);

    console.log(`\n${role}: SELECTED APPEAL`);
    console.log(await row.getText());

    const approveButton = await findApproveButton(row);

    assert(
        approveButton,
        `${role}: Approve button is unavailable.`
    );

    console.log(
        `${role}: ACCEPTING ${targetAppeal.studentName}'S APPEAL`
    );

    await approveButton.click();

    await pause(driver);

    // Handle an optional confirmation dialog.
    const overlays = await driver.findElements(
        By.css('.modal-overlay')
    );

    for (const overlay of overlays) {

        try {

            if (!(await overlay.isDisplayed())) continue;

            const buttons = await overlay.findElements(
                By.css('button')
            );

            for (const button of buttons) {

                const text = (await button.getText())
                    .trim()
                    .toLowerCase();

                if (
                    text === 'approve' &&
                    await button.isDisplayed() &&
                    await button.isEnabled()
                ) {
                    await button.click();
                    break;
                }
            }

        } catch (error) {

            if (error.name !== 'StaleElementReferenceError') {
                throw error;
            }
        }
    }

    await verifyStatus(driver, expectedStatus);

    passed++;

    console.log(
        `PASS: ${role} accepted the appeal.`
    );
}


// ==========================================
// DUPLICATE APPROVAL CHECK
// ==========================================

async function testDuplicateApproval(
    driver,
    role,
    expectedStatus
) {

    console.log(`\n${role}: DUPLICATE APPROVAL CHECK`);

    await verifyStatus(driver, expectedStatus);

    const row = await findSameAppeal(driver);

    const button = await findApproveButton(row);

    assert.strictEqual(
        button,
        null,
        `${role}: Duplicate approval was possible.`
    );

    passed++;

    console.log(
        `PASS: ${role} duplicate approval prevented.`
    );
}


// ==========================================
// FACULTY ADVISOR TEST
// ==========================================

async function runFATest(driver) {

    console.log('\n================================');
    console.log('FACULTY ADVISOR APPROVAL TEST');
    console.log('================================');

    // 1. FA LOGIN
    await login(
        driver,
        FA_ID,
        FA_PASSWORD,
        'FA'
    );

    // 2. OPEN APPEALS
    await openAppealsPage(driver, 'fa');

    await selectAllStatus(driver);

    // 3. SELECT TOPMOST APPEAL
    await saveAppealIdentity(driver);

    // 4. FA ACCEPTS APPEAL
    await approveAppeal(
        driver,
        'FA',
        'With HOD'
    );

    await testDuplicateApproval(
        driver,
        'FA',
        'With HOD'
    );

    console.log('\nFA APPROVAL COMPLETED.');

    // 5. FA LOGOUT
    await logout(driver, 'FA');
}


// ==========================================
// HOD TEST
// ==========================================

async function runHODTest(driver) {

    console.log('\n================================');
    console.log('HOD APPROVAL TEST');
    console.log('================================');

    // 6. HOD LOGIN
    await login(
        driver,
        HOD_ID,
        HOD_PASSWORD,
        'HOD'
    );

    // 7. OPEN HOD APPEALS
    await openAppealsPage(driver, 'hod');

    await selectAllStatus(driver);

    // 8. FIND THE EXACT SAME FA-APPROVED APPEAL
    const row = await findSameAppeal(driver);

    const rowText = await row.getText();

    console.log('\nHOD: SAME FA-APPROVED APPEAL FOUND');
    console.log(rowText);

    assert(
        rowText.includes('With HOD'),
        'The appeal is not awaiting HOD approval.'
    );

    // 9. HOD ACCEPTS THE SAME APPEAL
    await approveAppeal(
        driver,
        'HOD',
        'Approved (SA)'
    );

    await testDuplicateApproval(
        driver,
        'HOD',
        'Approved (SA)'
    );

    console.log('\nHOD APPROVAL COMPLETED.');
}


// ==========================================
// MAIN TEST RUNNER
// ==========================================

async function runApprovalTest() {

    let driver;

    console.log('\n================================');
    console.log('STARTING APPROVAL TEST SUITE');
    console.log('================================');

    try {

        driver = await new Builder()
            .forBrowser('chrome')
            .build();

        // EXACT SEQUENCE:
        // FA LOGIN -> ACCEPT -> LOGOUT
        // HOD LOGIN -> ACCEPT -> END

        await runFATest(driver);

        await runHODTest(driver);

        console.log('\nALL APPROVAL STEPS COMPLETED.');

    } catch (error) {

        failed++;

        console.error('\nTEST ERROR:', error);

    } finally {

        console.log('\n================================');
        console.log('FINAL TEST REPORT');
        console.log('================================');

        console.log(`Passed: ${passed}`);
        console.log(`Failed: ${failed}`);
        console.log(`Total: ${passed + failed}`);

        console.log('================================');

        if (driver) {
            await driver.quit();
        }
    }
}


// ==========================================
// START
// ==========================================

runApprovalTest();
