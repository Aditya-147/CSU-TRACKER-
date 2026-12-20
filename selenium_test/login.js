
const { Builder, By, until } = require('selenium-webdriver');
const assert = require('assert');

// =====================================
// VALID TEST ACCOUNT CREDENTIALS
// =====================================

const studentId = '01FE25BCS106';
const password = 'Abcd@12345';

async function runLoginTests() {

    let driver;

    const pause = async () => {
        await driver.sleep(2000);
    };

    try {

        driver = await new Builder()
            .forBrowser('chrome')
            .build();

        console.log('Chrome opened');

        // Open SEWT application
        await driver.get('http://localhost:5173');

        await driver.wait(
            until.elementLocated(By.id('login-id')),
            20000
        );

        await pause();

        // =====================================
        // TEST 1: LOGIN PAGE LOAD
        // =====================================

        const loginField = await driver.findElement(
            By.id('login-id')
        );

        assert.ok(await loginField.isDisplayed());

        console.log('TEST 1 PASSED: Login page loaded');

        await pause();

        // =====================================
        // TEST 2: EMPTY LOGIN VALIDATION
        // =====================================

        await driver.findElement(
            By.css('.login-submit')
        ).click();

        await pause();

        const error = await driver.findElement(
            By.css('.login-right form .login-error')
        );

        await driver.wait(
            until.elementTextContains(
                error,
                'Enter SRN / Gmail and password'
            ),
            5000
        );

        console.log('TEST 2 PASSED: Empty login validation');

        await pause();

        // =====================================
        // TEST 3: INVALID CAPTCHA VALIDATION
        // =====================================

        await driver.findElement(
            By.id('login-id')
        ).sendKeys('test@example.com');

        await pause();

        await driver.findElement(
            By.id('login-pw')
        ).sendKeys('testpassword');

        await pause();

        // W is not part of the CAPTCHA character set
        await driver.findElement(
            By.id('login-cap')
        ).sendKeys('WWWWW');

        
        await pause();

        await driver.findElement(
            By.css('.login-submit')
        ).click();

        await pause();

        const captchaError = await driver.findElement(
            By.css('.login-right form .login-error')
        );

        await driver.wait(
            until.elementTextContains(
                captchaError,
                'Incorrect security code'
            ),
            5000
        );

        console.log('TEST 3 PASSED: Invalid CAPTCHA validation');

        await pause();

       // TEST 4: Successful Login
console.log('Starting successful login test');

// Re-find the login fields instead of reusing old elements
const idField = await driver.wait(
    until.elementLocated(By.id('login-id')),
    10000
);

await idField.clear();
await idField.sendKeys('01FE25BCS106');

const passwordField = await driver.findElement(By.id('login-pw'));
await passwordField.clear();
await passwordField.sendKeys('Abcd@12345');

console.log('Valid student ID and password entered');

console.log('Please enter the displayed CAPTCHA manually.');

// Wait until you manually enter the CAPTCHA
await driver.wait(async () => {
    const captcha = await driver.findElement(By.id('login-cap'));
    const value = await captcha.getAttribute('value');
    return value && value.trim().length === 5;
}, 120000);

// Locate the button again immediately before clicking
const loginButton = await driver.wait(
    until.elementLocated(By.css('button[type="submit"]')),
    10000
);

await driver.wait(until.elementIsVisible(loginButton), 5000);
await loginButton.click();

console.log('Login button clicked');

// Wait for either successful dashboard navigation or a login error
await driver.wait(async () => {
    const dashboard = await driver.findElements(
        By.xpath("//h3[normalize-space()='Student Profile']")
    );

    const errors = await driver.findElements(
        By.css('.login-right form .login-error')
    );

    if (dashboard.length > 0 && await dashboard[0].isDisplayed()) {
        return 'success';
    }

    for (const error of errors) {
        const message = await error.getText();
        if (message.trim()) return message;
    }

    return false;
}, 15000).then(result => {
    if (result === 'success') {
        console.log('TEST 4 PASSED: Successful student login');
    } else {
        throw new Error('Login failed: ' + result);
    }
});
        // =====================================
        // FINAL RESULT
        // =====================================

        console.log('\n================================');
        console.log('ALL LOGIN TESTS COMPLETED');
        console.log('TEST 1: Login page load - PASSED');
        console.log('TEST 2: Empty validation - PASSED');
        console.log('TEST 3: Invalid CAPTCHA - PASSED');
        console.log('TEST 4: Successful login - PASSED');
        console.log('================================');

        await driver.sleep(3000);

    } catch (error) {

        console.error('\nLOGIN TEST FAILED:', error.message);

        throw error;

    } finally {

        if (driver) {
            await driver.sleep(2000);
            await driver.quit();
            console.log('Chrome closed');
        }
    }
}

runLoginTests();
